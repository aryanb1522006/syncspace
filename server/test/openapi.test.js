import assert from 'node:assert/strict';
import { test } from 'node:test';
import request from 'supertest';
import { app } from '../src/app.js';
import admin from '../src/routes/admin.js';
import applications from '../src/routes/applications.js';
import auth from '../src/routes/auth.js';
import integrations from '../src/routes/integrations.js';
import notifications from '../src/routes/notifications.js';
import projects from '../src/routes/projects.js';
import recommendations from '../src/routes/recommendations.js';
import students from '../src/routes/students.js';
import tasks from '../src/routes/tasks.js';
import teams from '../src/routes/teams.js';

test('the public OpenAPI document describes the mounted HTTP operations', async () => {
  const response = await request(app).get('/api/openapi.json').expect('Content-Type', /json/).expect(200);
  const { openapi, servers, paths, security, components } = response.body;
  assert.equal(openapi, '3.1.0');
  assert.equal(servers[0].url, '/api');
  assert.deepEqual(security, [{ bearerAuth: [] }]);
  assert.equal(components.securitySchemes.bearerAuth.scheme, 'bearer');
  assert.deepEqual(paths['/health/ready'].get.security, []);
  assert.ok(paths['/health/ready'].get.responses[503].content['application/json']);
  assert.deepEqual(paths['/auth/google'].post.security, []);
  assert.deepEqual(paths['/metrics'].get.security, [{ metricsToken: [] }]);
  assert.ok(paths['/projects/{id}/apply'].post.responses[201]);
  assert.ok(paths['/teams/{id}/members/{studentId}'].delete.responses[204]);
  assert.deepEqual(paths['/integrations/linkedin/profile'].post.requestBody.content['application/json'].example.fields, ['photo']);

  const operations = [];
  const routers = { admin, applications, auth, integrations, notifications, projects, recommendations, students, tasks, teams };
  for (const [prefix, router] of Object.entries(routers)) {
    for (const { route } of router.stack) {
      if (!route) continue;
      const relativePath = route.path === '/' ? '' : route.path.replace(/:(\w+)/g, '{$1}');
      for (const method of Object.keys(route.methods)) operations.push(method + ' /' + prefix + relativePath);
    }
  }
  for (const { route } of app.router.stack) {
    if (!route) continue;
    for (const method of Object.keys(route.methods)) operations.push(method + ' ' + route.path.replace(/^\/api/, ''));
  }
  const documented = Object.entries(paths).flatMap(([path, verbs]) =>
    Object.keys(verbs).filter((method) => method !== 'parameters').map((method) => method + ' ' + path)
  );
  assert.deepEqual(documented.sort(), operations.sort());
});
