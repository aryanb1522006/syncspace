CREATE TABLE application_acceptance_emails (
  application_id BIGINT PRIMARY KEY REFERENCES applications(id) ON DELETE CASCADE,
  delivery_key UUID NOT NULL DEFAULT gen_random_uuid(),
  team_id BIGINT NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  recipient TEXT NOT NULL,
  project_title TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  available_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  attempts INTEGER NOT NULL DEFAULT 0,
  sent_at TIMESTAMPTZ,
  failed_at TIMESTAMPTZ
);

CREATE INDEX application_acceptance_emails_pending
  ON application_acceptance_emails (available_at)
  WHERE sent_at IS NULL AND failed_at IS NULL;

ALTER TABLE application_acceptance_emails ENABLE ROW LEVEL SECURITY;
