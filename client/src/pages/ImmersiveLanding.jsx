import { Compass, MessageSquare, UsersRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Logo } from '../components/Logo.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import '../landing/hybrid.css';

const steps = [
  { icon: Compass, title: 'Find a project that fits', copy: 'Compare projects by the skills they need and the time they ask for.' },
  { icon: MessageSquare, title: 'Ask, then apply', copy: 'Ask the project owner a question and track your application in one place.' },
  { icon: UsersRound, title: 'Build with your team', copy: 'Use a shared workspace to assign tasks, track deadlines, and see progress.' }
];

export function Landing() {
  const { user } = useAuth();
  const entryRoute = user ? '/dashboard' : '/login';
  const entryLabel = user ? 'Open dashboard' : 'Sign in';

  return <div className="hybrid-landing">
    <header className="hybrid-nav">
      <div className="hybrid-wrap hybrid-nav__inner">
        <Logo />
        <nav aria-label="Primary navigation">
          <Link to={entryRoute}>{user ? 'Dashboard' : 'Sign in'}</Link>
        </nav>
      </div>
    </header>

    <main>
      <section className="hybrid-hero" aria-labelledby="hybrid-title">
        <div className="hybrid-wrap hybrid-hero__content">
          <p className="hybrid-eyebrow">Campus project matching</p>
          <h1 id="hybrid-title">Find your people.<br /><em>Build something real.</em></h1>
          <p className="hybrid-subhead">Find a campus project that fits your skills, or post an idea and bring a team together.</p>
          <div className="hybrid-hero__actions">
            <Link className="hybrid-pill" to={entryRoute}>{entryLabel}</Link>
            {!user && <Link className="hybrid-secondary" to="/register?intent=join">Create an account</Link>}
          </div>
        </div>
      </section>

      <section className="hybrid-wrap hybrid-process" aria-labelledby="hybrid-process-title">
        <h2 id="hybrid-process-title">How SyncSpace works</h2>
        <div className="hybrid-steps">
          {steps.map(({ icon: Icon, title, copy }) => <article key={title}>
            <Icon aria-hidden="true" />
            <h3>{title}</h3><p>{copy}</p>
          </article>)}
        </div>
      </section>
    </main>

    <footer className="hybrid-footer">
      <div className="hybrid-wrap"><span>© {new Date().getFullYear()} SyncSpace</span></div>
    </footer>
  </div>;
}
