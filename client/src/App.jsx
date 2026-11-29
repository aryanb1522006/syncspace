import { lazy, Suspense, useEffect } from 'react';
import { matchPath, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { AppShell, ShellDataProvider } from './components/AppShell.jsx';
import { useAuth } from './context/AuthContext.jsx';
import { Landing } from './pages/ImmersiveLanding.jsx';
import { Login } from './pages/Login.jsx';
import { Register } from './pages/Register.jsx';

// The landing and sign-in pages are what a first visit sees, so they ship in
// the main bundle. Every signed-in page is split into its own chunk and only
// downloaded when it is opened.
const page = (load, name) => lazy(() => load().then((module) => ({ default: module[name] })));
const Applications = page(() => import('./pages/Applications.jsx'), 'Applications');
const CreateProject = page(() => import('./pages/CreateProject.jsx'), 'CreateProject');
const EditProject = page(() => import('./pages/EditProject.jsx'), 'EditProject');
const GitHubCallback = page(() => import('./pages/GitHubCallback.jsx'), 'GitHubCallback');
const LinkedInCallback = page(() => import('./pages/LinkedInCallback.jsx'), 'LinkedInCallback');
const Dashboard = page(() => import('./pages/Dashboard.jsx'), 'Dashboard');
const MemberProfile = page(() => import('./pages/MemberProfile.jsx'), 'MemberProfile');
const OwnerDashboard = page(() => import('./pages/OwnerDashboard.jsx'), 'OwnerDashboard');
const OwnerApplications = page(() => import('./pages/OwnerApplications.jsx'), 'OwnerApplications');
const ProfileEdit = page(() => import('./pages/ProfileEdit.jsx'), 'ProfileEdit');
const ProjectDetail = page(() => import('./pages/ProjectDetail.jsx'), 'ProjectDetail');
const Teams = page(() => import('./pages/Teams.jsx'), 'Teams');
const TeamWorkspace = page(() => import('./pages/TeamWorkspace.jsx'), 'TeamWorkspace');
const AdminProjects = page(() => import('./pages/AdminProjects.jsx'), 'AdminProjects');


const pageTitles = [
  ['/', 'Find your project team'],
  ['/login', 'Sign in'],
  ['/register', 'Create an account'],
  ['/dashboard', 'Discover projects'],
  ['/applications', 'Your applications'],
  ['/projects/mine', 'My projects'],
  ['/projects/new', 'Post a project'],
  ['/projects/:id/edit', 'Edit project'],
  ['/projects/:id/applications', 'Applications'],
  ['/projects/:id', 'Project'],
  ['/profile', 'Your profile'],
  ['/teams', 'My teams'],
  ['/team/:id', 'Team workspace'],
  ['/admin/projects', 'Admin control']
];

// Keeps the browser tab title in step with the page that is open.
function PageTitle() {
  const { pathname } = useLocation();
  useEffect(() => {
    const match = pageTitles.find(([pattern]) => matchPath(pattern, pathname));
    const profile = pathname.startsWith('/profiles/') || (pathname.endsWith('/profile') && pathname !== '/profile');
    const title = profile ? 'Member profile' : match?.[1];
    document.title = title ? `${title} · SyncSpace` : 'SyncSpace';
  }, [pathname]);
  return null;
}

function Protected({ children }) {
  const { user, sessionExpired } = useAuth();
  const location = useLocation();
  return user ? children : <Navigate to="/login" replace state={{
    sessionExpired,
    from: `${location.pathname}${location.search}`
  }} />;
}

function AdminOnly({ children }) {
  const { user } = useAuth();
  return user?.isAdmin ? children : <Navigate to="/dashboard" replace />;
}

// Signed-in pages share one data provider that stays mounted across
// navigation, so the sidebar's teams and notifications are not refetched on
// every route change.
function SignedInLayout() {
  return <Protected>
    <ShellDataProvider>
      <Suspense fallback={<AppShell><div className="loading">Loading…</div></AppShell>}><Outlet /></Suspense>
    </ShellDataProvider>
  </Protected>;
}


export default function App() {
  return <>
    <PageTitle />
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route element={<SignedInLayout />}>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/applications" element={<Applications />} />
        <Route path="/projects/mine" element={<OwnerDashboard />} />
        <Route path="/projects/new" element={<CreateProject />} />
        <Route path="/projects/:id/edit" element={<EditProject />} />
        <Route path="/projects/:id/applications" element={<OwnerApplications />} />
        <Route path="/projects/:projectId/applications/:applicationId/profile" element={<MemberProfile />} />
        <Route path="/projects/:id" element={<ProjectDetail />} />
        <Route path="/profile" element={<ProfileEdit />} />
        <Route path="/integrations/github/callback" element={<GitHubCallback />} />
        <Route path="/integrations/linkedin/callback" element={<LinkedInCallback />} />
        <Route path="/profiles/users/:userId" element={<MemberProfile />} />
        <Route path="/profiles/:id" element={<MemberProfile />} />
        <Route path="/teams" element={<Teams />} />
        <Route path="/team/:id" element={<TeamWorkspace />} />
        <Route path="/admin/projects" element={<AdminOnly><AdminProjects /></AdminOnly>} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  </>;
}
