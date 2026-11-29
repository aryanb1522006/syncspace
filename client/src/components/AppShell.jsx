import { Compass, FileText, FolderKanban, LogOut, PlusCircle, ShieldCheck, UsersRound } from 'lucide-react';
import { createContext, useContext, useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { api } from '../api/resources.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Logo } from './Logo.jsx';
import { NotificationMenu, useNotifications } from './NotificationMenu.jsx';
import { ProfileAvatar } from './ProfileAvatar.jsx';

const ShellDataContext = createContext(null);

// Teams and notifications for the sidebar. `enabled` is false when a shared
// provider above already loads them, so a page does not fetch them again.
function useShellDataState(enabled) {
  const [teams, setTeams] = useState([]);
  const notifications = useNotifications(enabled);

  useEffect(() => {
    if (!enabled) return undefined;
    let active = true;
    const refresh = () => api.listTeams()
      .then(({ teams: rows }) => { if (active) setTeams(rows); })
      .catch(() => {});
    refresh();
    const timer = window.setInterval(() => { if (!document.hidden) refresh(); }, 60_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [enabled]);

  return { teams, notifications };
}

export function ShellDataProvider({ children }) {
  const value = useShellDataState(true);
  return <ShellDataContext.Provider value={value}>{children}</ShellDataContext.Provider>;
}

export function AppShell({ children, rightRail, className = '' }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const shared = useContext(ShellDataContext);
  const local = useShellDataState(!shared);
  const { teams, notifications } = shared ?? local;

  const teamRoute = teams.length === 1 ? `/team/${teams[0].id}` : '/teams';
  const nav = [
    { to: '/dashboard', label: 'Discover', icon: Compass },
    { to: '/applications', label: 'Applications', icon: FileText },
    { to: '/projects/mine', label: 'My projects', icon: FolderKanban },
    { to: teamRoute, label: teams.length > 1 ? `Teams (${teams.length})` : 'My team', icon: UsersRound, team: true },
    ...(user?.isAdmin ? [{ to: '/admin/projects', label: 'Admin control', icon: ShieldCheck }] : [])
  ];
  const name = user?.profile?.name ?? user?.name ?? user?.email?.split('@')[0] ?? 'SyncSpace member';
  const email = user?.email ?? '';
  const navClass = (item) => ({ isActive }) => isActive || (item.team && (location.pathname === '/teams' || location.pathname.startsWith('/team/'))) ? 'active' : undefined;

  const renderNavItems = () => nav.map((item) => {
    const Icon = item.icon;
    return <NavLink key={item.label} to={item.to} className={navClass(item)} aria-label={item.label}><Icon aria-hidden="true" /><span>{item.label}</span></NavLink>;
  });

  return <div className={`app-shell app-theme ${className}`.trim()}>
    <aside className="sidebar">
      <Logo to="/dashboard" />
      <nav aria-label="Application navigation">{renderNavItems()}</nav>
      <NavLink className="sidebar__post" to="/projects/new" aria-label="Post a project"><PlusCircle aria-hidden="true" /><span>Post a project</span></NavLink>
      <div className="sidebar__account">
        <div className="sidebar__notifications"><NotificationMenu {...notifications} /></div>
        <NavLink className="person" to="/profile" aria-label={email ? `${name} ${email}` : name}>
          <ProfileAvatar name={name} photoUrl={user?.profile?.avatar_url} />
          <span className="person__copy"><strong>{name}</strong>{email && <small>{email}</small>}</span>
        </NavLink>
        <button className="sidebar__utility" type="button" onClick={logout} aria-label="Sign out"><LogOut aria-hidden="true" /><span>Sign out</span></button>
      </div>
    </aside>
    <div className="app-area">
      <div className="mobile-top">
        <Logo to="/dashboard" />
        <div className="mobile-top__actions">
          <NotificationMenu {...notifications} />
          <NavLink className="icon-button mobile-profile" to="/profile" aria-label="Your profile">
            <ProfileAvatar name={name} photoUrl={user?.profile?.avatar_url} label="" />
          </NavLink>
          <button className="icon-button mobile-logout" type="button" onClick={logout} aria-label="Sign out"><LogOut aria-hidden="true" /></button>
        </div>
      </div>
      <div className="app-content">{children}</div>
    </div>
    {rightRail && <aside className="right-rail">{rightRail}</aside>}
    <nav className="mobile-nav" aria-label="Mobile application navigation" style={{ gridTemplateColumns: `repeat(${nav.length + 1}, 1fr)` }}>
      {renderNavItems()}
      <NavLink to="/projects/new" aria-label="Post a project"><PlusCircle aria-hidden="true" /><span>Post</span></NavLink>
    </nav>
  </div>;
}
