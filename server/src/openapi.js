import { z } from 'zod';
import { projectRecommendationQuery } from './routes/recommendations.js';
import { MAX_LINKEDIN_AUTHORIZATION_CODE_LENGTH } from './services/linkedinIdentity.js';

const ref = (name) => ({ $ref: '#/components/schemas/' + name });
const string = (properties = {}) => ({ type: 'string', ...properties });
const integer = (minimum, maximum) => ({ type: 'integer', minimum, maximum });
const flag = { type: 'boolean' };
const choice = (...values) => ({ type: 'string', enum: values });
const array = (items, properties = {}) => ({ type: 'array', items, ...properties });
const object = (properties, required = []) => ({ type: 'object', properties, required });
const nullable = (schema) => ({ anyOf: [schema, { type: 'null' }] });
const envelope = (name, schema) => object({ [name]: schema }, [name]);
const text = (minLength, maxLength) => string({ minLength, maxLength });
const dateTime = string({ format: 'date-time' });
const dateInput = { anyOf: [dateTime, string({ format: 'date' })] };
const id = { anyOf: [integer(1), string({ pattern: '^[1-9][0-9]*$' })] };
const score = integer(0, 100);
const projectStatus = choice('open', 'forming', 'active', 'completed', 'cancelled');
const taskStatus = choice('todo', 'in_progress', 'done');
const applicationStatus = choice('pending', 'accepted', 'rejected');
const importance = choice('required', 'preferred');

const json = (schema, example) => ({ 'application/json': { schema, ...(example === undefined ? {} : { example }) } });
const response = (description, schema, example) => ({ description, ...(schema ? { content: json(schema, example) } : {}) });
const query = (name, schema, description) => ({ name, in: 'query', schema, description });
const jsonBody = (schema, example) => ({ required: true, content: json(schema, example) });
const errorDescriptions = {
  400: 'Invalid request', 401: 'Authentication required or invalid credentials',
  403: 'The caller is not allowed to perform the operation', 404: 'Resource not found',
  409: 'Conflicting state', 410: 'Operation is no longer available',
  413: 'Request body too large', 422: 'No importable data', 429: 'Rate limit reached',
  502: 'External provider returned an error', 503: 'Service or provider unavailable'
};

function operation(tag, summary, {
  auth = true, status = 200, schema, example, body, parameters = [], errors = [], responses = {}, rateLimited = true
} = {}) {
  const errorCodes = new Set([...errors, ...(auth ? [401, 403] : []),
    ...(body?.content['application/json'] ? [400, 413] : []), ...(rateLimited ? [429] : [])]);
  const failures = Object.fromEntries([...errorCodes].map((code) => [code, response(errorDescriptions[code], ref('Error'))]));
  return {
    tags: [tag], summary,
    ...(auth === true ? {} : { security: auth ? [{ [auth]: [] }] : [] }),
    parameters,
    ...(body ? { requestBody: body } : {}),
    responses: {
      [status]: response(status === 204 ? 'No content' : status === 201 ? 'Created' : 'Success', schema, example),
      ...failures,
      ...responses
    }
  };
}

const health = (summary, schema, example, responses = {}) => operation('Health', summary, {
  auth: false, schema, example, responses, rateLimited: false
});
const outcome = (key, name) => envelope(key, ref(name));
const list = (key, name) => envelope(key, array(ref(name)));
const profile = outcome('student', 'Student');
const project = outcome('project', 'Project');
const authResult = ref('SignIn');
const connection = ref('Integrations');
const providerErrors = [400, 404, 409, 502, 503];
const limitedProviderResponse = {
  429: {
    description: 'Request or provider rate limit reached',
    content: { ...json(ref('Error')), 'text/plain': { schema: string() } }
  }
};
const redirect = (description) => ({
  description, headers: { Location: { schema: string({ format: 'uri' }) } }
});
const recommendationParameters = z.toJSONSchema(projectRecommendationQuery, { io: 'input', unrepresentable: 'any' }).properties;
const discoveryQuery = [
  query('limit', integer(1, 20), 'Maximum results. Defaults to 6.'),
  query('skill', recommendationParameters.skill, 'Case-insensitive substring of a required/preferred skill name or category.'),
  query('domain', recommendationParameters.domain, 'Case-insensitive exact domain.'),
  query('sort', recommendationParameters.sort, 'Order by match (default) or earliest deadline.')
];
const taskFields = { title: text(2, 180), assignedTo: nullable(id), status: taskStatus, dueDate: dateInput };
const projectFields = {
  title: text(3, 120), description: text(20, 4000), domain: text(2, 80),
  teamSize: integer(2, 20), commitmentHoursPerWeek: integer(1, 168),
  deadline: dateInput, status: projectStatus,
  skills: array(object({ skillId: id, importance }, ['skillId', 'importance']), { minItems: 1, maxItems: 20 })
};
const projectExample = {
  title: 'Campus energy dashboard',
  description: 'Build a dashboard for campus electricity readings and identify unusual energy usage.',
  domain: 'Climate Tech', teamSize: 4, commitmentHoursPerWeek: 5,
  deadline: '2030-04-30', skills: [{ skillId: 1, importance: 'required' }]
};
const email = string({ format: 'email', maxLength: 254 });
const loginFields = { email, password: text(1, 72) };
const contactFields = { whatsappNumber: string(), discordUsername: string(), contactEmail: string() };
const exchangeBody = (maxCodeLength) => jsonBody(object({
  code: text(1, maxCodeLength), verifier: string({ pattern: '^[A-Za-z0-9_-]{43,128}$' }), state: text(1, 2000)
}, ['code', 'verifier', 'state']));
const callback = (provider) => operation('Connected profiles', 'Return from ' + provider + ' authorization', {
  auth: false, status: 303, errors: [400, 409],
  parameters: [
    { ...query('state', text(1, 2000), 'Signed provider connection state.'), required: true },
    query('code', string(), 'Provider authorization code.'),
    query('error', string(), 'Provider error when authorization was declined.')
  ],
  responses: { 303: redirect('Redirect to the browser OAuth completion page') }
});
const authorize = (provider) => operation('Connected profiles', 'Start ' + provider + ' authorization', {
  schema: object({ requestId: string({ format: 'uuid' }), url: string({ format: 'uri' }) }, ['requestId', 'url']),
  errors: [404, 503]
});
const exportBody = (includeSections) => ({
  required: true,
  content: { 'multipart/form-data': { schema: object({
    export: string({ format: 'binary', description: 'LinkedIn ZIP or CSV export, up to 5 MiB.' }),
    ...(includeSections ? { sections: string({ description: 'Optional JSON array of section names returned by preview.' }) } : {})
  }, ['export']) } }
});
const importErrors = [400, 404, 409, 422];

const paths = {
  '/health': { get: health('Check API liveness', object({ status: choice('ok'), service: choice('syncspace-api') }, ['status', 'service']), { status: 'ok', service: 'syncspace-api' }) },
  '/health/live': { get: health('Check process liveness', envelope('status', choice('ok')), { status: 'ok' }) },
  '/health/ready': { get: health('Check database readiness', object({ status: choice('ready'), database: choice('connected') }, ['status', 'database']), { status: 'ready', database: 'connected' }, {
    503: response('Database unavailable', object({ status: choice('not_ready'), database: choice('unavailable') }, ['status', 'database']), { status: 'not_ready', database: 'unavailable' })
  }) },
  '/openapi.json': { get: operation('Health', 'Download this OpenAPI contract', { auth: false, schema: { type: 'object' } }) },
  '/metrics': { get: operation('Health', 'Read Prometheus metrics', {
    auth: 'metricsToken', errors: [404], responses: {
      200: { description: 'Prometheus metrics', content: { 'text/plain': { schema: string() } } }
    }
  }) },
  '/auth/register': { post: operation('Authentication', 'Register a password account when enabled', {
    auth: false, status: 201, schema: authResult, errors: [403, 409], body: jsonBody(object({
      ...loginFields, password: text(8, 72), name: text(2, 100), department: text(2, 100), year: integer(1, 8)
    }, ['email', 'password', 'name']))
  }) },
  '/auth/login': { post: operation('Authentication', 'Sign in with email and password when enabled', {
    auth: false, schema: authResult, errors: [401, 403], body: jsonBody(object(loginFields, ['email', 'password']))
  }) },
  '/auth/google': { post: operation('Authentication', 'Exchange a verified Google ID credential for a SyncSpace token', {
    auth: false, schema: authResult, errors: [401, 403, 409, 503], body: jsonBody(envelope('credential', text(100, 10000)))
  }) },
  '/students/me': { get: operation('Profiles', 'Read your profile', { schema: profile, errors: [404] }) },
  '/students/me/team-contacts': {
    get: operation('Profiles', 'Read your optional team contacts', { schema: outcome('contacts', 'TeamContacts'), errors: [404] }),
    put: operation('Profiles', 'Update your optional team contacts', {
      schema: outcome('contacts', 'TeamContacts'), errors: [404], body: jsonBody(object(contactFields, Object.keys(contactFields)))
    })
  },
  '/students/skills/dictionary': { get: operation('Profiles', 'List canonical skills', { schema: list('skills', 'Skill') }) },
  '/students/by-user/{userId}': { get: operation('Profiles', 'Read a campus profile by stable user ID', { schema: profile, errors: [404] }) },
  '/students/{id}': {
    get: operation('Profiles', 'Read a campus profile by profile ID', { schema: profile, errors: [404] }),
    put: operation('Profiles', 'Update your own profile', { schema: profile, errors: [404], body: jsonBody({
      ...object({ name: text(2, 100), department: nullable(text(2, 100)), year: nullable(integer(1, 8)),
        bio: text(0, 1000), interests: array(text(1, 80), { maxItems: 12 }), availabilityHoursPerWeek: integer(0, 168),
        shareProfileLinks: flag, linkedinUrl: nullable(string()) }), minProperties: 1
    }) })
  },
  '/students/{id}/resume': {
    get: operation('Profiles', 'Download an existing private PDF as its owner', {
      errors: [404], responses: {
        200: { description: 'Existing PDF', content: { 'application/pdf': { schema: string({ format: 'binary' }) } } },
        302: redirect('Redirect to a short-lived private storage URL')
      }
    }),
    post: {
      ...operation('Profiles', 'Retired résumé upload', { status: 410, schema: ref('Error'), responses: { 410: response(errorDescriptions[410], ref('Error')) } }),
      deprecated: true
    }
  },
  '/students/{id}/skills': { put: operation('Profiles', 'Replace your profile skills', {
    schema: profile, errors: [404], body: jsonBody(envelope('skills', array(object({ skillId: id, proficiency: integer(1, 5) }, ['skillId', 'proficiency']), { maxItems: 200 })))
  }) },
  '/students/{id}/skills/{skillId}': {
    put: operation('Profiles', 'Add a canonical skill to your profile', { schema: profile, errors: [400, 404] }),
    delete: operation('Profiles', 'Remove a skill from your profile', { schema: profile, errors: [400, 404] })
  },
  '/projects/public/search': { get: operation('Projects', 'Search public projects in the default college', {
    auth: false, schema: object({ projects: array(ref('PublicProject')), count: integer(0, 6) }, ['projects', 'count']),
    parameters: [query('skill', text(0, 80), 'Optional skill filter.')], errors: [400]
  }) },
  '/projects': {
    get: operation('Projects', 'List projects within your college', {
      schema: list('projects', 'Project'),
      parameters: [query('mine', choice('true'), 'Set to true to list your own projects.'),
        query('skill', string(), 'Optional skill filter.'), query('domain', string(), 'Optional domain filter.')]
    }),
    post: operation('Projects', 'Create a project with required/preferred skills', {
      status: 201, schema: project, errors: [409],
      body: jsonBody(object(projectFields, Object.keys(projectFields).filter((key) => key !== 'status')), projectExample)
    })
  },
  '/projects/{id}': {
    get: operation('Projects', 'Read a project and any contacts visible to you', { schema: project, errors: [404] }),
    put: operation('Projects', 'Edit a project you own', {
      schema: project, errors: [404, 409], body: jsonBody({ ...object(projectFields), minProperties: 1 })
    }),
    delete: operation('Projects', 'Delete a project you own', { status: 204, errors: [404] })
  },
  '/projects/{id}/queries': {
    get: operation('Projects', 'List project questions visible to you', { schema: list('queries', 'ProjectQuery'), errors: [404] }),
    post: operation('Projects', 'Ask a project question', {
      status: 201, schema: outcome('query', 'ProjectQuery'), errors: [404], body: jsonBody(envelope('question', text(10, 800)))
    })
  },
  '/projects/{id}/queries/{queryId}/respond': { put: operation('Projects', 'Respond once to a project question you own', {
    schema: outcome('query', 'ProjectQuery'), errors: [404, 409], body: jsonBody(envelope('response', text(2, 800)))
  }) },
  '/projects/{id}/apply': { post: operation('Applications', 'Apply to an eligible project', {
    status: 201, schema: outcome('application', 'Application'), errors: [404, 409]
  }) },
  '/projects/{id}/applications': { get: operation('Applications', 'List applications for a project you own', {
    schema: list('applications', 'Application'), errors: [404]
  }) },
  '/projects/{id}/applications/{applicationId}/profile': { get: operation('Applications', 'Read an applicant profile as the project owner', {
    schema: profile, errors: [400, 404]
  }) },
  '/applications': { get: operation('Applications', 'List your submitted applications', { schema: list('applications', 'Application') }) },
  '/applications/{id}': { put: operation('Applications', 'Accept or reject a pending application as project owner', {
    schema: envelope('result', object({
      applicationId: id, status: choice('accepted', 'rejected'), teamId: nullable(id), memberCount: integer(0)
    }, ['applicationId', 'status', 'teamId'])), errors: [404, 409],
    body: jsonBody(envelope('status', choice('accepted', 'rejected')), { status: 'accepted' })
  }) },
  '/recommendations/projects': { get: operation('Recommendations', 'Filter and rank eligible projects', {
    schema: object({ recommendations: array(ref('Recommendation')), domains: array(string()) }, ['recommendations', 'domains']),
    parameters: discoveryQuery, errors: [400, 404], example: { recommendations: [], domains: ['Climate Tech'] }
  }) },
  '/recommendations/teammates/{projectId}': { get: operation('Recommendations', 'Rank teammates against a project skill gap as owner', {
    schema: object({ projectId: id, skillGap: array(object({ skillId: id, name: string(), importance, weight: integer(1, 2) })),
      candidates: array(object({ id, name: string(), coverageScore: score })) }, ['projectId', 'skillGap', 'candidates']),
    parameters: [query('limit', integer(1, 20), 'Maximum results. Defaults to 6.')], errors: [404]
  }) },
  '/teams': { get: operation('Teams', 'List workspaces you can access', { schema: list('teams', 'Team') }) },
  '/teams/{id}': { get: operation('Teams', 'Read a team workspace as a member or owner', { schema: outcome('team', 'Team'), errors: [404] }) },
  '/teams/{id}/group-invite': { put: operation('Teams', 'Set or clear the group invite as owner', {
    schema: envelope('groupInviteUrl', nullable(string())), body: jsonBody(envelope('groupInviteUrl', text(0, 250)))
  }) },
  '/teams/{id}/members/{studentId}': { delete: operation('Teams', 'Remove a member as project owner', { status: 204, errors: [400, 404] }) },
  '/teams/{id}/tasks': { post: operation('Teams', 'Add a workspace task', {
    status: 201, schema: outcome('task', 'Task'), body: jsonBody(object(taskFields, ['title']), { title: 'Review the project brief' })
  }) },
  '/tasks/{id}': { put: operation('Teams', 'Update a workspace task', {
    schema: outcome('task', 'Task'), errors: [404],
    body: jsonBody({ ...object({ ...taskFields, dueDate: nullable(dateInput) }), minProperties: 1 }, { status: 'done' })
  }) },
  '/notifications': { get: operation('Notifications', 'List your notifications', { schema: list('notifications', 'Notification') }) },
  '/notifications/{id}/read': { put: operation('Notifications', 'Mark one of your notifications as read', {
    schema: outcome('notification', 'Notification'), errors: [404]
  }) },
  '/admin/projects': { get: operation('Administration', 'List projects in your college as administrator', { schema: list('projects', 'Project') }) },
  '/admin/audit': { get: operation('Administration', 'List moderation audit entries', { schema: envelope('audit', array(ref('AuditEntry'))) }) },
  '/admin/projects/{id}': { delete: operation('Administration', 'Delete a college project with audited confirmation', {
    schema: object({ deletedProject: ref('Project'), audit: ref('AuditEntry') }, ['deletedProject', 'audit']),
    errors: [404, 409], body: jsonBody(object({ confirmation: text(1, 120), reason: text(8, 500) }, ['confirmation', 'reason']))
  }) },
  '/integrations': { get: operation('Connected profiles', 'Read your connected profiles and skill evidence', { schema: connection, errors: [404] }) },
  '/integrations/github/authorize': { get: authorize('GitHub') },
  '/integrations/github/callback': { get: callback('GitHub') },
  '/integrations/github/exchange': { post: operation('Connected profiles', 'Complete a GitHub connection', {
    schema: connection, body: exchangeBody(200), errors: providerErrors, responses: limitedProviderResponse
  }) },
  '/integrations/github/sync': { post: operation('Connected profiles', 'Review evidence from public GitHub repositories', {
    schema: connection, errors: providerErrors, responses: limitedProviderResponse
  }) },
  '/integrations/github': { delete: operation('Connected profiles', 'Disconnect GitHub', {
    schema: connection, parameters: [query('deleteEvidence', choice('true', 'false'), 'Whether to remove imported evidence.')], errors: [400, 404]
  }) },
  '/integrations/linkedin/authorize': { get: authorize('LinkedIn') },
  '/integrations/linkedin/callback': { get: callback('LinkedIn') },
  '/integrations/linkedin/exchange': { post: operation('Connected profiles', 'Complete a LinkedIn profile connection', {
    schema: connection, body: exchangeBody(MAX_LINKEDIN_AUTHORIZATION_CODE_LENGTH), errors: providerErrors, responses: limitedProviderResponse
  }) },
  '/integrations/linkedin/profile': { post: operation('Connected profiles', 'Apply your LinkedIn name, photo, or both', {
    schema: profile, errors: [404, 409], body: jsonBody(envelope('fields', array(choice('name', 'photo'), { minItems: 1, maxItems: 2 })), { fields: ['photo'] })
  }) },
  '/integrations/linkedin/account': { delete: operation('Connected profiles', 'Disconnect the LinkedIn account', { schema: connection, errors: [404] }) },
  '/integrations/linkedin/preview': { post: operation('Connected profiles', 'Preview sections in a LinkedIn export', {
    schema: envelope('sections', array(ref('ExportSection'))), body: exportBody(false), errors: importErrors, responses: limitedProviderResponse
  }) },
  '/integrations/linkedin/import': { post: operation('Connected profiles', 'Import selected LinkedIn export sections for review', {
    schema: { allOf: [connection, envelope('import', object({ sectionsFound: array(string()), evidenceCount: integer(0) }, ['sectionsFound', 'evidenceCount']))] },
    body: exportBody(true), errors: importErrors, responses: limitedProviderResponse
  }) },
  '/integrations/linkedin': { delete: operation('Connected profiles', 'Remove LinkedIn export evidence', { schema: connection, errors: [404] }) },
  '/integrations/skills/review': { post: operation('Connected profiles', 'Apply selected reviewed skills', {
    schema: { allOf: [connection, object({ addedSkillIds: array(id), profileSkills: array(ref('Skill')) }, ['addedSkillIds', 'profileSkills'])] },
    errors: [404, 409], body: jsonBody(object({
      reviewIds: array(string({ format: 'uuid' }), { minItems: 1, maxItems: 2, uniqueItems: true }),
      skillIds: array(integer(1), { maxItems: 500, uniqueItems: true })
    }, ['reviewIds', 'skillIds']))
  }) },
  '/integrations/skills/{skillId}/decision': { post: operation('Connected profiles', 'Approve or reject a skill suggestion', {
    schema: { allOf: [connection, envelope('result', { type: 'object' })] }, errors: [404, 409],
    body: jsonBody(object({ decision: choice('approved', 'rejected'), proficiency: integer(1, 5) }, ['decision']))
  }) },
  '/integrations/evidence/visibility': { put: operation('Connected profiles', 'Set who can see evidence', {
    schema: connection, errors: [404], body: jsonBody(object({
      evidenceIds: array(id, { minItems: 1, maxItems: 1000 }), visibility: choice('private', 'team', 'college')
    }, ['evidenceIds', 'visibility']))
  }) }
};

for (const [path, methods] of Object.entries(paths)) {
  const parameters = [...path.matchAll(/\{(\w+)\}/g)].map(([, name]) => ({
    name, in: 'path', required: true, schema: string({ pattern: '^[1-9][0-9]*$' })
  }));
  if (parameters.length) methods.parameters = parameters;
}

const projectSummaryFields = {
  id, title: string(), domain: string(), description: string(), teamSize: integer(2), status: projectStatus,
  commitmentHoursPerWeek: integer(1), deadline: dateTime, skills: array(ref('Skill'))
};
const schemas = {
  Error: envelope('error', object({ message: string(), details: {} }, ['message'])),
  SignIn: object({ token: string(), user: object({
    id, email, role: string(), collegeId: id, profile: nullable(ref('Student')), emailVerified: flag,
    authProvider: string(), isAdmin: flag, capabilities: array(string())
  }, ['id', 'email', 'role', 'collegeId']) }, ['token', 'user']),
  Student: object({
    id, user_id: id, userId: id, name: string(), email, department: nullable(string()),
    year: nullable(integer(1, 8)), bio: nullable(string()), interests: array(string()),
    availability_hours_per_week: integer(0, 168), skills: array(ref('Skill')), avatar_url: nullable(string())
  }, ['id', 'name']),
  Skill: object({ id, skillId: id, name: string(), category: nullable(string()), importance, proficiency: integer(1, 5) }, ['name']),
  PublicProject: object(projectSummaryFields, ['id', 'title', 'domain']),
  Project: object({
    ...projectSummaryFields, owner_id: id, ownerName: nullable(string()), memberCount: integer(0),
    descriptionSummary: nullable(string()), canViewTeamContacts: flag
  }, ['id', 'title', 'domain']),
  Recommendation: { allOf: [ref('Project'), object({
    match: object({ score, breakdown: { type: 'object' } }, ['score', 'breakdown']),
    recommendation: object({
      finalScore: score, skillScore: score, cosineScore: score, semanticAvailable: flag,
      weights: object({ skillScore: { type: 'number' }, cosineScore: { type: 'number' } }),
      matchedSkills: array(ref('Skill')), relatedSkills: array({ type: 'object' }),
      unmatchedSkills: array(ref('Skill')), summary: nullable(string())
    }, ['finalScore', 'skillScore', 'cosineScore', 'semanticAvailable']),
    similarProjects: array(object({ projectId: id, title: string(), similarityScore: { type: 'number' }, differences: { type: 'object' } }))
  }, ['match', 'recommendation', 'similarProjects'])] },
  ProjectQuery: object({ id, projectId: id, question: string(), response: nullable(string()), status: choice('open', 'answered'), createdAt: dateTime },
    ['id', 'projectId', 'question', 'status']),
  Application: object({ id, status: applicationStatus, projectId: id, project_id: id, student_id: id, teamId: nullable(id) }, ['id', 'status']),
  Task: object({
    id, team_id: id, title: string(), assigned_to: nullable(id), status: taskStatus,
    due_date: nullable(dateInput), assignee_name: nullable(string())
  }, ['id', 'title', 'status']),
  Team: object({
    id, projectId: id, projectTitle: string(), domain: string(), projectStatus, ownerId: id,
    teamSize: integer(2), memberCount: integer(0), groupInviteUrl: nullable(string()),
    members: array(ref('Student')), tasks: array(ref('Task'))
  }, ['id', 'projectId', 'projectTitle']),
  TeamContacts: object(Object.fromEntries(Object.keys(contactFields).map((name) => [name, nullable(string())]))),
  Notification: object({ id, message: string(), is_read: flag, created_at: dateTime, team_id: nullable(id) }, ['id', 'message', 'is_read']),
  AuditEntry: object({ id, reason: string(), action: string(), createdAt: dateTime, adminEmail: email }, ['id', 'reason']),
  Integrations: object({
    github: object({ configured: flag, connection: nullable({ type: 'object' }) }, ['configured', 'connection']),
    linkedin: object({ configured: flag, account: nullable(object({
      name: string(), pictureUrl: nullable(string()), connectedAt: dateTime, nameApplied: flag, photoApplied: flag
    })), connection: nullable({ type: 'object' }) }, ['configured', 'account', 'connection']),
    reviewIds: array(string({ format: 'uuid' })), skills: array({ type: 'object' }), savedEvidence: array({ type: 'object' })
  }, ['github', 'linkedin', 'reviewIds', 'skills', 'savedEvidence']),
  ExportSection: object({ name: string(), evidenceCount: integer(0), skills: array(string()), profileText: string() },
    ['name', 'evidenceCount', 'skills', 'profileText'])
};

export const openApi = {
  openapi: '3.1.0',
  info: {
    title: 'SyncSpace API', version: '0.1.0',
    description: 'Campus project discovery, application decisions, and shared team workspaces. Protected operations use a SyncSpace access token issued by the active sign-in method.'
  },
  servers: [{ url: '/api', description: 'API on the host serving this document' }],
  security: [{ bearerAuth: [] }],
  paths,
  components: {
    schemas,
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      metricsToken: { type: 'http', scheme: 'bearer', description: 'Dedicated server metrics token.' }
    }
  }
};
