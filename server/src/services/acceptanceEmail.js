import { query } from '../config/db.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';

export async function sendAcceptanceEmail(job, { apiKey, from, appOrigin, fetchImpl = fetch }) {
  const workspace = new URL(`/#/team/${job.team_id}`, appOrigin);
  const title = job.project_title.replace(/\s+/g, ' ').trim();
  const response = await fetchImpl('https://api.resend.com/emails', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(10_000),
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': `syncspace-acceptance/${job.delivery_key}`
    },
    body: JSON.stringify({
      from,
      to: [job.recipient],
      subject: `You were accepted to ${title}`,
      text: `Your application to ${title} was accepted. Your SyncSpace team workspace is ready.\n\nOpen your workspace: ${workspace.href}`
    })
  });
  if (response.ok) return { sent: true, retry: false };
  return { sent: false, retry: [408, 409, 429].includes(response.status) || response.status >= 500, status: response.status };
}

export async function deliverNextAcceptanceEmail({ send = sendAcceptanceEmail } = {}) {
  // A lease keeps API replicas from sending the same job concurrently. The
  // retry window stays inside the provider's 24-hour idempotency window.
  const { rows: [job] } = await query(`
    UPDATE application_acceptance_emails
    SET attempts = attempts + 1, available_at = NOW() + INTERVAL '1 minute'
    WHERE application_id = (
      SELECT application_id FROM application_acceptance_emails
      WHERE sent_at IS NULL AND failed_at IS NULL AND available_at <= NOW()
        AND created_at > NOW() - INTERVAL '23 hours'
      ORDER BY available_at, application_id LIMIT 1 FOR UPDATE SKIP LOCKED
    ) RETURNING *`);
  if (!job) return;

  const result = await send(job, {
    apiKey: env.resendApiKey,
    from: env.acceptanceEmailFrom,
    appOrigin: env.clientOrigins[0]
  }).catch(() => ({ sent: false, retry: true }));

  const retryDelay = Math.min(60 * 2 ** Math.min(job.attempts - 1, 5), 1800);
  await query(`UPDATE application_acceptance_emails
    SET sent_at = CASE WHEN $3 THEN NOW() END,
        failed_at = CASE WHEN NOT $3 AND NOT $4 THEN NOW() END,
        available_at = NOW() + $5 * INTERVAL '1 second'
    WHERE application_id = $1 AND attempts = $2`,
  [job.application_id, job.attempts, result.sent, result.retry, retryDelay]);
  if (!result.sent) {
    logger.warn({ applicationId: job.application_id, status: result.status, retry: result.retry }, 'Acceptance email was not sent');
  }
}

export function startAcceptanceEmailWorker() {
  if (!env.acceptanceEmailConfigured) return async () => {};
  let running;
  const tick = () => {
    running ??= deliverNextAcceptanceEmail()
      .catch((error) => logger.error({ code: error.code }, 'Acceptance email worker failed'))
      .finally(() => { running = null; });
  };
  const timer = setInterval(tick, 3000).unref();
  tick();
  return async () => {
    clearInterval(timer);
    await running;
  };
}
