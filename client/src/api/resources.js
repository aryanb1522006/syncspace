import { request } from './http.js';

// Demo mode is on by default for `vite` dev and off by default for production
// builds; VITE_DEMO_MODE overrides either. The demo store is loaded on demand,
// so a live build never downloads it.
const demoSetting = import.meta.env.VITE_DEMO_MODE;
export const demoMode = demoSetting ? demoSetting !== 'false' : import.meta.env.DEV;
const use = (demo, real) => demoMode ? import('./demoStore.js').then(({ demoApi }) => demo(demoApi)) : real();
const json = (value) => JSON.stringify(value);

// Several components ask for the same data when a page opens (the auth
// context and the dashboard both load the signed-in profile, for example).
// Calls made while an identical request is still running share its result.
const shareInFlight = (load) => {
  let pending = null;
  return () => {
    pending ??= load().finally(() => { pending = null; });
    return pending;
  };
};

export const api = {
  login: (input) => use((demo) => demo.login(input), () => request('/auth/login', { method: 'POST', body: json(input) })),
  register: (input) => use((demo) => demo.register(input), () => request('/auth/register', { method: 'POST', body: json(input) })),
  googleLogin: (credential) => request('/auth/google', { method: 'POST', body: json({ credential }) }),
  getMe: shareInFlight(() => use((demo) => demo.getMe(), () => request('/students/me'))),
  getMyTeamContacts: () => use((demo) => demo.getMyTeamContacts(), () => request('/students/me/team-contacts')),
  saveMyTeamContacts: (input) => use((demo) => demo.saveMyTeamContacts(input), () => request('/students/me/team-contacts', { method: 'PUT', body: json(input) })),
  getStudent: (id) => use((demo) => demo.getStudent(id), () => request(`/students/${id}`)),
  getStudentByUserId: (userId) => use((demo) => demo.getStudentByUserId(userId), () => request(`/students/by-user/${userId}`)),
  getApplicantProfile: (projectId, applicationId) => use(
    (demo) => demo.getApplicantProfile(projectId, applicationId),
    () => request(`/projects/${projectId}/applications/${applicationId}/profile`)
  ),
  updateProfile: (id, input) => use((demo) => demo.updateProfile(id, input), () => request(`/students/${id}`, { method: 'PUT', body: json(input) })),
  addSkill: (id, skillId) => use((demo) => demo.editSkill(skillId), () => request(`/students/${id}/skills/${skillId}`, { method: 'PUT' })),
  removeSkill: (id, skillId) => use((demo) => demo.editSkill(skillId, true), () => request(`/students/${id}/skills/${skillId}`, { method: 'DELETE' })),
  listSkills: () => use((demo) => demo.listSkills(), () => request('/students/skills/dictionary')),
  updateProject: (id, input) => use((demo) => demo.updateProject(id, input), () => request(`/projects/${id}`, { method: 'PUT', body: json(input) })),
  deleteProject: (id) => use((demo) => demo.deleteProject(id), () => request(`/projects/${id}`, { method: 'DELETE' })),
  adminProjects: () => use((demo) => demo.adminProjects(), () => request('/admin/projects')),
  adminAudit: () => use((demo) => demo.adminAudit(), () => request('/admin/audit')),
  adminDeleteProject: (id, input) => use((demo) => demo.adminDeleteProject(id, input), () => request(`/admin/projects/${id}`, { method: 'DELETE', body: json(input) })),
  publicProjectSearch: (skill = '') => use((demo) => demo.publicProjectSearch(skill), () => request(`/projects/public/search?skill=${encodeURIComponent(skill)}`)),
  listProjects: (search = '') => use((demo) => demo.listProjects(search), () => request(`/projects${search}`)),
  createProject: (input) => use((demo) => demo.createProject(input), () => request('/projects', { method: 'POST', body: json(input) })),
  recommendations: (limit, { skill, domain, sort, signal } = {}) => {
    const params = new URLSearchParams();
    if (limit) params.set('limit', limit);
    if (skill) params.set('skill', skill);
    if (domain) params.set('domain', domain);
    if (sort) params.set('sort', sort);
    const query = params.size ? `?${params}` : '';
    return use(
      (demo) => demo.recommendations({ limit, skill, domain, sort }),
      () => request(`/recommendations/projects${query}`, { signal })
    );
  },
  getProject: (id) => use((demo) => demo.getProject(id), () => request(`/projects/${id}`)),
  listProjectQueries: (id) => use((demo) => demo.listProjectQueries(id), () => request(`/projects/${id}/queries`)),
  createProjectQuery: (id, question) => use((demo) => demo.createProjectQuery(id, question), () => request(`/projects/${id}/queries`, { method: 'POST', body: json({ question }) })),
  answerProjectQuery: (projectId, queryId, response) => use((demo) => demo.answerProjectQuery(projectId, queryId, response), () => request(`/projects/${projectId}/queries/${queryId}/respond`, { method: 'PUT', body: json({ response }) })),
  apply: (id) => use((demo) => demo.apply(id), () => request(`/projects/${id}/apply`, { method: 'POST' })),
  listApplications: () => use((demo) => demo.listApplications(), () => request('/applications')),
  projectApplications: (id) => use((demo) => demo.projectApplications(id), () => request(`/projects/${id}/applications`)),
  decideApplication: (id, status) => use((demo) => demo.decideApplication(id, status), () => request(`/applications/${id}`, { method: 'PUT', body: json({ status }) })),
  listTeams: shareInFlight(() => use((demo) => demo.listTeams(), () => request('/teams'))),
  getTeam: (id) => use((demo) => demo.getTeam(id), () => request(`/teams/${id}`)),
  saveGroupInvite: (id, groupInviteUrl) => use((demo) => demo.saveGroupInvite(id, groupInviteUrl), () => request(`/teams/${id}/group-invite`, { method: 'PUT', body: json({ groupInviteUrl }) })),
  removeTeamMember: (id, studentId) => use((demo) => demo.removeTeamMember(id, studentId), () => request(`/teams/${id}/members/${studentId}`, { method: 'DELETE' })),
  createTask: (id, input) => use((demo) => demo.createTask(id, input), () => request(`/teams/${id}/tasks`, { method: 'POST', body: json(input) })),
  updateTask: (id, input) => use((demo) => demo.updateTask(id, input), () => request(`/tasks/${id}`, { method: 'PUT', body: json(input) })),
  notifications: shareInFlight(() => use((demo) => demo.notifications(), () => request('/notifications'))),
  readNotification: (id) => use((demo) => demo.readNotification(id), () => request(`/notifications/${id}/read`, { method: 'PUT' })),
  // GitHub / LinkedIn profile intelligence needs real OAuth and real
  // uploads, so demo mode reports it as unavailable instead of faking data.
  integrations: () => use(() => Promise.resolve({ demo: true }), () => request('/integrations')),
  githubAuthorizeUrl: (browserChallenge) => liveOnly(() => request(`/integrations/github/authorize?browserChallenge=${encodeURIComponent(browserChallenge)}`)),
  githubExchange: (code, state, verifier) => liveOnly(() => request('/integrations/github/exchange', { method: 'POST', body: json({ code, state, verifier }) })),
  githubSync: () => liveOnly(() => request('/integrations/github/sync', { method: 'POST' })),
  githubDisconnect: (deleteEvidence) => liveOnly(() => request(`/integrations/github?deleteEvidence=${deleteEvidence ? 'true' : 'false'}`, { method: 'DELETE' })),
  linkedinAuthorizeUrl: (browserChallenge) => liveOnly(() => request(`/integrations/linkedin/authorize?browserChallenge=${encodeURIComponent(browserChallenge)}`)),
  linkedinExchange: (code, state, verifier) => liveOnly(() => request('/integrations/linkedin/exchange', { method: 'POST', body: json({ code, state, verifier }) })),
  linkedinUseDetails: (fields) => liveOnly(() => request('/integrations/linkedin/profile', { method: 'POST', body: json({ fields }) })),
  linkedinDisconnect: () => liveOnly(() => request('/integrations/linkedin/account', { method: 'DELETE' })),
  linkedinPreview: (file) => liveOnly(() => {
    const body = new FormData(); body.append('export', file);
    return request('/integrations/linkedin/preview', { method: 'POST', body });
  }),
  linkedinImport: (file, sections) => liveOnly(() => {
    const body = new FormData(); body.append('export', file);
    body.append('confirm', 'true'); body.append('sections', JSON.stringify(sections));
    return request('/integrations/linkedin/import', { method: 'POST', body });
  }),
  linkedinDelete: () => liveOnly(() => request('/integrations/linkedin', { method: 'DELETE' })),
  updateReviewedSkills: (reviewIds, skillIds) => liveOnly(() => request('/integrations/skills/review', {
    method: 'POST', body: json({ reviewIds, skillIds })
  })),
  setEvidenceVisibility: (evidenceIds, visibility) => liveOnly(() => request('/integrations/evidence/visibility', { method: 'PUT', body: json({ evidenceIds, visibility }) }))
};

function liveOnly(real) {
  return demoMode ? Promise.reject(new Error('Connected profiles need the live API (set VITE_DEMO_MODE=false).')) : real();
}
