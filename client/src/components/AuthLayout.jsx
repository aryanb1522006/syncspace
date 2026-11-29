import { ArrowLeft, Check } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Logo } from './Logo.jsx';

const highlights = [
  'Matches ranked by your skills and weekly hours',
  'Ask project owners questions before you apply',
  'Tasks, teammates, and contacts in one workspace'
];

// Shared two-column frame for the sign-in and sign-up pages.
export function AuthLayout({ title, copy, children }) {
  return <main className="auth-page app-theme">
    <aside className="auth-brand">
      <Logo />
      <div className="auth-brand__glow" aria-hidden="true" />
      <div className="auth-brand__body">
        <h1>{title}</h1>
        <p>{copy}</p>
        <ul>{highlights.map((item) => <li key={item}><Check aria-hidden="true" />{item}</li>)}</ul>
      </div>
      <small>© {new Date().getFullYear()} SyncSpace</small>
    </aside>
    <div className="auth-form-wrap">
      <div className="auth-form-frame">
        <Link className="back-link" to="/"><ArrowLeft aria-hidden="true" />Back to home</Link>
        {children}
      </div>
    </div>
  </main>;
}
