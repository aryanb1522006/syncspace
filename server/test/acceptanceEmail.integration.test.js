import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';

process.env.RESEND_API_KEY = 'test-only-resend-key';
process.env.ACCEPTANCE_EMAIL_FROM = 'SyncSpace <team@example.test>';
process.env.CLIENT_ORIGIN = 'https://syncspace.example.test';

const { app } = await import('../src/app.js');
const { query, pool } = await import('../src/config/db.js');
const { deliverNextAcceptanceEmail, sendAcceptanceEmail } = await import('../src/services/acceptanceEmail.js');
const { integrationFixture } = await import('../test-fixtures/integrationHarness.js');
after(() => pool.end());

test('acceptance emails link to the workspace and use a stable delivery key across retries', async () => {
  const job = { team_id: 31, recipient: 'student@example.test', project_title: 'Campus\n energy', delivery_key: 'delivery-key' };
  const calls = [];
  const options = {
    apiKey: 'test-only', from: 'team@example.test', appOrigin: 'https://syncspace.example.test',
    fetchImpl: async (url, request) => {
      calls.push({ url, request });
      return new Response(null, { status: calls.length === 1 ? 429 : 200 });
    }
  };
  assert.deepEqual(await sendAcceptanceEmail(job, options), { sent: false, retry: true, status: 429 });
  assert.deepEqual(await sendAcceptanceEmail(job, options), { sent: true, retry: false });
  const [first, second] = calls;
  assert.equal(first.url, 'https://api.resend.com/emails');
  assert.equal(first.request.headers['Idempotency-Key'], second.request.headers['Idempotency-Key']);
  const message = JSON.parse(first.request.body);
  assert.deepEqual(message.to, ['student@example.test']);
  assert.equal(message.subject, 'You were accepted to Campus energy');
  assert.match(message.text, /https:\/\/syncspace\.example\.test\/#\/team\/31/);
});

test('only accepted applications queue mail and competing workers claim it once', { skip: process.env.RUN_DB_TESTS !== 'true' }, async () => {
  const fixture = await integrationFixture();
  const auth = (call, user) => call.set('Authorization', `Bearer ${user.token}`);
  const apply = async (user) => (await auth(request(app).post(`/api/projects/${fixture.project.id}/apply`), user).expect(201)).body.application.id;
  const decide = (applicationId, status) => auth(request(app).put(`/api/applications/${applicationId}`), fixture.owner).send({ status });
  try {
    const acceptedId = await apply(fixture.candidate);
    const rejectedId = await apply(fixture.stranger);
    await decide(rejectedId, 'rejected').expect(200);
    const { body } = await decide(acceptedId, 'accepted').expect(200);
    await decide(acceptedId, 'accepted').expect(409);
    const { rows } = await query('SELECT application_id FROM application_acceptance_emails WHERE application_id = ANY($1::bigint[])', [[acceptedId, rejectedId]]);
    assert.deepEqual(rows.map((row) => Number(row.application_id)), [Number(acceptedId)]);

    let sent = 0;
    const deliver = () => deliverNextAcceptanceEmail({ send: async (job) => {
      sent += 1;
      assert.equal(job.recipient, fixture.candidate.email);
      assert.equal(Number(job.team_id), body.result.teamId);
      return { sent: true, retry: false };
    } });
    await Promise.all([deliver(), deliver()]);
    assert.equal(sent, 1);
    const { rows: [job] } = await query('SELECT sent_at, attempts FROM application_acceptance_emails WHERE application_id = $1', [acceptedId]);
    assert.ok(job.sent_at);
    assert.equal(job.attempts, 1);
  } finally {
    await fixture.cleanup();
  }
});
