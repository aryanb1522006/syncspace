import { ChevronRight, Clock3, SlidersHorizontal, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api/resources.js';
import { AppShell } from '../components/AppShell.jsx';
import { ProjectRow } from '../components/ProjectRow.jsx';

function WeekRail({ profile, applications }) {
  const latest = applications[0];
  return <>
    <section><h2>Your profile</h2><p className="discover-availability"><Clock3 />{profile.availability_hours_per_week ?? 0} hours available per week</p><Link className="rail-plain" to="/profile"><span>{profile.skills?.length ? `${profile.skills.length} skills added` : 'Add your skills'}</span><ChevronRight /></Link></section>
    <section><h3>Your applications</h3>{latest ? <Link className="rail-row" to="/applications"><span className="avatar avatar--lavender">{latest.title.split(' ').map((part) => part[0]).slice(0, 2).join('')}</span><span>{latest.title} · <em>{latest.status}</em></span><ChevronRight /></Link> : <p>No applications yet.</p>}</section>
  </>;
}

function StudentDashboard() {
  const [searchParams, setSearchParams] = useSearchParams();
  const skill = (searchParams.get('skill') ?? '').slice(0, 80);
  const skillFilter = skill.trim();
  const [projects, setProjects] = useState([]);
  const [domains, setDomains] = useState([]);
  const [profile, setProfile] = useState(null);
  const [applications, setApplications] = useState([]);
  const [domain, setDomain] = useState('');
  const [sort, setSort] = useState('match');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([api.getMe(), api.listApplications()])
      .then(([profileResult, applicationResult]) => {
        if (!active) return;
        setProfile(profileResult.student);
        setApplications(applicationResult.applications);
      })
      .catch(() => {}); // Sidebar data is supplementary to the project results.
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    setError('');
    const timer = setTimeout(() => {
      api.recommendations(undefined, { skill: skillFilter, domain, sort, signal })
        .then((result) => {
          if (signal.aborted) return;
          setProjects(result.recommendations);
          setDomains(result.domains ?? [...new Set(result.recommendations.map((project) => project.domain))]);
        })
        .catch((reason) => { if (!signal.aborted) setError(reason.message); })
        .finally(() => { if (!signal.aborted) setLoading(false); });
    }, skillFilter ? 200 : 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [domain, skillFilter, sort]);

  const updateSkill = (event) => {
    const nextSkill = event.target.value;
    const nextParams = new URLSearchParams(searchParams);
    if (nextSkill) nextParams.set('skill', nextSkill);
    else nextParams.delete('skill');
    setSearchParams(nextParams, { replace: true });
  };

  return <AppShell rightRail={profile && <WeekRail profile={profile} applications={applications} />}>
    <header className="page-header"><div><h1>{skillFilter ? `Projects using “${skillFilter}”` : 'Discover projects'}</h1><p>See your matches and filter by skill or domain.</p></div></header>
    <div className="filters">
      <label><SlidersHorizontal /><select aria-label="Filter by domain" value={domain} onChange={(event) => setDomain(event.target.value)}><option value="">All domains</option>{domain && !domains.includes(domain) && <option>{domain}</option>}{domains.map((item) => <option key={item}>{item}</option>)}</select></label>
      <label><Sparkles /><input aria-label="Filter by skill" value={skill} maxLength={80} onChange={updateSkill} placeholder="Filter by skill" /></label>
      <label><span className="sort-icon">↕</span><select aria-label="Sort projects" value={sort} onChange={(event) => setSort(event.target.value)}><option value="match">Best match</option><option value="deadline">Deadline</option></select></label>
    </div>
    <div className="project-list" aria-busy={loading}>{loading ? <div className="loading">Finding your strongest matches…</div> : error ? <div className="empty-panel"><h2>Projects could not be loaded</h2><p>{error}</p></div> : projects.length ? projects.map((project) => <ProjectRow key={project.id} project={project} />) : <div className="empty-panel"><h2>{skillFilter || domain ? 'No projects match these filters' : 'No new matches right now'}</h2><p>{skillFilter || domain ? 'Try changing your skill or domain filter.' : 'Projects you already applied to move into Applications.'}</p></div>}</div>
  </AppShell>;
}

export function Dashboard() {
  return <StudentDashboard />;
}
