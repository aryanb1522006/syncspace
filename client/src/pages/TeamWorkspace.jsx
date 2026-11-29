import { ArrowLeft, Check, Circle, Plus, RefreshCw, UserRound } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { api, demoMode } from '../api/resources.js';
import { getSocket } from '../api/socket.js';
import { AppShell } from '../components/AppShell.jsx';
import { Button } from '../components/Button.jsx';
import { Modal } from '../components/Modal.jsx';
import { TeamContacts } from '../components/TeamContacts.jsx';
import { useAuth } from '../context/AuthContext.jsx';


const columns = [['todo', 'To do'], ['in_progress', 'In progress'], ['done', 'Done']];
const nextStatus = { todo: 'in_progress', in_progress: 'done', done: 'todo' };

function TeamRail({ team, isOwner }) {
  const done = team.tasks.filter((task) => task.status === 'done').length;
  return <>
    <section><h2>Task progress</h2><div className="task-progress"><span style={{ '--progress': `${done / Math.max(team.tasks.length, 1) * 360}deg` }} /><strong>{done} of {team.tasks.length}<small>tasks complete</small></strong></div></section>
    {isOwner && <Button variant="secondary" to={`/projects/${team.projectId ?? team.project_id}/applications`}>Review applications</Button>}
  </>;
}

export function TeamWorkspace() {
  const { id } = useParams();
  const { user } = useAuth();
  return <Workspace key={`${user?.id}:${id}`} id={id} user={user} />;
}

function Workspace({ id, user }) {
  const navigate = useNavigate();
  const { hash } = useLocation();
  const [team, setTeam] = useState(null);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState({ title: '', assignedTo: '', dueDate: '' });
  const [error, setError] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [memberAction, setMemberAction] = useState(null);
  const [membershipBusy, setMembershipBusy] = useState(false);
  const [membershipError, setMembershipError] = useState('');
  const refreshInFlight = useRef(false);
  const dataRevision = useRef(0);
  const refresh = useCallback(async ({ silent = false } = {}) => {
    if (refreshInFlight.current) return;
    refreshInFlight.current = true;
    const revision = dataRevision.current;
    if (!silent) setSyncing(true);
    try {
      const { team: value } = await api.getTeam(id);
      if (revision !== dataRevision.current) return;
      setTeam(value);
      setLastUpdated(new Date());
      setError('');
    } catch (reason) {
      if ([401, 403, 404].includes(reason.status)) setTeam(null);
      setError(reason.message);
    } finally {
      refreshInFlight.current = false;
      if (!silent) setSyncing(false);
    }
  }, [id]);

  const liveUpdates = useRef(false);
  useEffect(() => {
    refresh();
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') refresh({ silent: true });
    };
    // Polling is only a fallback for when the live socket is not connected.
    const timer = window.setInterval(() => { if (!liveUpdates.current) refreshWhenVisible(); }, 15_000);
    window.addEventListener('focus', refreshWhenVisible);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refreshWhenVisible);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [refresh]);
  const teamLoaded = Boolean(team);
  useEffect(() => {
    if (teamLoaded && hash === '#team-contacts-title') {
      document.getElementById('team-contacts-title')?.scrollIntoView?.({ block: 'start' });
    }
  }, [teamLoaded, hash]);
  useEffect(() => {
    if (demoMode || !id) return undefined;
    const teamId = Number(id);
    let socket = null;
    let cancelled = false;
    // Room membership lives on the server and is lost on every reconnect,
    // so join on each 'connect' (initial and automatic reconnects) and
    // refresh to pick up any task changes missed while offline.
    const join = () => {
      liveUpdates.current = true;
      socket.emit('workspace:join', teamId);
      refresh({ silent: true });
    };
    const lost = () => { liveUpdates.current = false; };
    const onTaskEvent = () => refresh();
    const revoke = (revokedId) => {
      if (Number(revokedId) !== teamId) return;
      dataRevision.current += 1;
      setTeam(null);
      setError('You no longer have access to this team.');
    };
    getSocket().then((value) => {
      if (cancelled) return;
      socket = value;
      socket.on('connect', join);
      socket.on('disconnect', lost);
      socket.on('task:created', onTaskEvent);
      socket.on('task:updated', onTaskEvent);
      socket.on('workspace:access-revoked', revoke);
      if (socket.connected) join();
      else socket.connect();
    }).catch(() => {});
    return () => {
      cancelled = true;
      liveUpdates.current = false;
      if (!socket) return;
      socket.emit('workspace:leave', teamId);
      socket.off('connect', join);
      socket.off('disconnect', lost);
      socket.off('task:created', onTaskEvent);
      socket.off('task:updated', onTaskEvent);
      socket.off('workspace:access-revoked', revoke);
      // Disconnect so the next workspace visit re-authenticates with the
      // current token instead of reusing a previous user's session.
      socket.disconnect();
    };
  }, [id, refresh]);
  const grouped = useMemo(() => Object.fromEntries(columns.map(([key]) => [key, team?.tasks.filter((task) => task.status === key) ?? []])), [team]);
  const move = async (task) => { try { await api.updateTask(task.id, { status: nextStatus[task.status] }); await refresh(); } catch (reason) { setError(reason.message); } };
  const add = async (event) => {
    event.preventDefault(); setError('');
    const input = { title: draft.title, assignedTo: draft.assignedTo ? Number(draft.assignedTo) : null, ...(draft.dueDate ? { dueDate: draft.dueDate } : {}) };
    try { await api.createTask(id, input); setAdding(false); setDraft({ title: '', assignedTo: '', dueDate: '' }); await refresh(); } catch (reason) { setError(reason.message); }
  };
  const changeMembership = async () => {
    setMembershipBusy(true);
    setMembershipError('');
    try {
      await api.removeTeamMember(id, memberAction.id);
      dataRevision.current += 1;
      if (memberAction.leave) {
        navigate('/teams', { replace: true });
        return;
      }
      setTeam((current) => current && ({
        ...current,
        members: current.members.filter((member) => Number(member.id) !== Number(memberAction.id)),
        contacts: (current.contacts ?? []).filter((contact) => Number(contact.studentId) !== Number(memberAction.id)),
        tasks: current.tasks.map((task) => Number(task.assigned_to) === Number(memberAction.id) && task.status !== 'done'
          ? { ...task, assigned_to: null, assignee_name: null } : task)
      }));
      setMemberAction(null);
      await refresh();
    } catch (reason) {
      setMembershipError(reason.message);
    } finally {
      setMembershipBusy(false);
    }
  };

  if (error && !team) return <AppShell><div className="empty-panel"><h2>Workspace could not be opened</h2><p>{error}</p><Button to="/teams">Back to teams</Button></div></AppShell>;
  if (!team) return <AppShell><div className="loading">Opening the workspace…</div></AppShell>;
  const projectId = team.projectId ?? team.project_id;
  const projectTitle = team.projectTitle ?? team.project_title;
  const projectStatus = team.projectStatus ?? team.project_status;
  const teamSize = team.teamSize ?? Math.max(team.members.length, 4);
  const openSpots = Math.max(teamSize - team.members.length, 0);
  const isOwner = Number(team.ownerId ?? team.owner_id) === Number(user?.id);
  const ownerName = team.ownerName ?? 'Project creator';
  const ownerInitials = ownerName.split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase();
  const ownerUserId = team.ownerUserId ?? team.ownerId ?? team.owner_id;
  const ownerProfileId = team.ownerProfileId ?? team.owner_profile_id;
  const ownerProfilePath = ownerUserId ? `/profiles/users/${ownerUserId}` : ownerProfileId ? `/profiles/${ownerProfileId}` : null;
  const memberProfilePath = (member) => (member.userId ?? member.user_id)
    ? `/profiles/users/${member.userId ?? member.user_id}`
    : `/profiles/${member.profileId ?? member.id}`;
  const currentMember = team.members.find((member) => Number(member.userId ?? member.user_id) === Number(user?.id));
  const confirmMemberChange = (member, leave = false) => {
    setMembershipError('');
    setMemberAction({ id: member.profileId ?? member.id, name: member.name, leave });
  };

  return <AppShell className="workspace-shell" rightRail={<TeamRail team={team} isOwner={isOwner} />}>
    <Link className="back-link app-back" to="/teams"><ArrowLeft />My teams</Link>
    <header className="workspace-head"><div><h1>{projectTitle} workspace</h1><p><i />{projectStatus} · {team.members.length} of {teamSize} spots filled</p></div><Button variant="secondary" to={`/projects/${projectId}`}>View project</Button></header>
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="board-title"><div><h2>Task board</h2><p className="workspace-sync" aria-live="polite"><i />{syncing ? 'Syncing workspace…' : lastUpdated ? `Live updates · checked ${new Intl.DateTimeFormat('en-IN', { hour: '2-digit', minute: '2-digit' }).format(lastUpdated)}` : 'Connecting live updates…'}</p></div><div className="board-title__actions"><Button variant="secondary" onClick={() => refresh()} disabled={syncing}><RefreshCw className={syncing ? 'is-spinning' : ''} />Refresh</Button><Button onClick={() => setAdding(true)}><Plus />Add task</Button></div></div>
    <div className="task-board">{columns.map(([status, label]) => <section className={`task-column task-column--${status}`} key={status}><h3>{label} · {grouped[status].length}</h3>{grouped[status].map((task) => <article className="task" key={task.id}><button onClick={() => move(task)} aria-label={`Move ${task.title} to ${nextStatus[task.status]}`}>{task.status === 'done' ? <Check /> : <Circle />}</button><div><h4>{task.title}</h4><div><span className={`mini-avatar ${task.assigned_to ? '' : 'unassigned'}`}>{task.assigned_to ? task.assignee_name.split(' ').map((part) => part[0]).join('') : <UserRound />}</span><span>{task.assignee_name ?? 'Unassigned'}</span><time>{task.due_date ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(new Date(task.due_date)) : '—'}</time></div></div></article>)}</section>)}</div>
    {adding && <Modal title="Add a task" onClose={() => setAdding(false)}><form className="modal-form" onSubmit={add}><label>Task title<input autoFocus value={draft.title} onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))} minLength="2" required /></label><label>Assign to<select value={draft.assignedTo} onChange={(event) => setDraft((current) => ({ ...current, assignedTo: event.target.value }))}><option value="">Unassigned</option>{team.members.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}</select></label><label>Due date<input type="date" value={draft.dueDate} onChange={(event) => setDraft((current) => ({ ...current, dueDate: event.target.value }))} /></label><div><Button type="button" variant="secondary" onClick={() => setAdding(false)}>Cancel</Button><Button type="submit">Add task</Button></div></form></Modal>}
    <section className="workspace-team" aria-labelledby="workspace-team-title">
      <h2 id="workspace-team-title">Team members</h2>
      <div className="members-strip">
        <div className="member member--owner"><span className="avatar avatar--mint">{ownerInitials}</span><div>
          <strong>{ownerProfilePath ? <Link to={ownerProfilePath} aria-label={`View ${ownerName}'s profile`}>{ownerName}</Link> : ownerName}</strong>
          <small>Creator</small>{team.ownerEmail && <small>{team.ownerEmail}</small>}
        </div></div>
        {team.members.map((member, index) => <div className="member" key={member.id}>
          <span className={`avatar ${index % 2 ? 'avatar--lavender' : 'avatar--mint'}`}>{member.initials ?? member.name.split(' ').map((part) => part[0]).join('')}</span>
          <div><strong><Link to={memberProfilePath(member)} aria-label={`View ${member.name}'s profile`}>{member.name}</Link></strong>
            <small>{member.role_label || 'Collaborator'}</small>{member.email && <small>{member.email}</small>}
          </div>
        </div>)}
        {openSpots > 0 && <div className="member member--open"><span><UserRound /></span><strong>{openSpots} {openSpots === 1 ? 'spot' : 'spots'} open</strong></div>}
      </div>
    <div className="workspace-membership">
      {isOwner && team.members.length > 0 && <details><summary>Manage members</summary>
        <ul className="team-contacts__list">{team.members.map((member) =>
          <li key={member.id}><strong>{member.name}</strong>
            <Button variant="secondary" onClick={() => confirmMemberChange(member)} aria-label={`Remove ${member.name}`}>Remove</Button>
          </li>)}</ul>
      </details>}
      {!isOwner && currentMember && <Button variant="secondary" onClick={() => confirmMemberChange(currentMember, true)}>Leave team</Button>}
    </div>
    </section>
    <TeamContacts team={team} isOwner={isOwner} onInviteChanged={(groupInviteUrl) => {
      dataRevision.current += 1;
      setTeam((current) => current && ({ ...current, groupInviteUrl }));
    }} />
    {memberAction && <Modal title={memberAction.leave ? 'Leave this team?' : `Remove ${memberAction.name}?`}
      onClose={() => { if (!membershipBusy) setMemberAction(null); }}>
      <div className="modal-form">
        <p>{memberAction.leave ? 'You’ll lose access to the workspace and team contacts.' : 'This member will lose access to the workspace and team contacts.'} Manage external group membership separately.</p>
        {membershipError && <p className="form-error" role="alert">{membershipError}</p>}
        <div><Button variant="secondary" disabled={membershipBusy} onClick={() => setMemberAction(null)}>Cancel</Button>
          <Button disabled={membershipBusy} onClick={changeMembership}>{membershipBusy ? 'Updating…' : memberAction.leave ? 'Leave team' : 'Remove member'}</Button></div>
      </div>
    </Modal>}
  </AppShell>;
}
