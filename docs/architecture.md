# SyncSpace Architecture

SyncSpace is a pnpm monorepo with a React/Vite client and an Express API backed by PostgreSQL. It uses stateless JWT authentication, REST polling for notifications, and Socket.IO updates for workspace tasks.

```mermaid
flowchart LR
  Client[React client] -->|JSON + JWT| API[Express API]
  Client <-->|Workspace events| Socket[Socket.IO]
  API --> Auth[Auth middleware]
  API --> Services[Domain services]
  Services --> Matching[Matching and embeddings]
  Services --> Storage[Storage adapter]
  Services --> Models[SQL models]
  Models --> DB[(PostgreSQL)]
  Storage --> LegacyPDF[Private existing files]
  Services --> Email[Acceptance outbox and Resend]
```

## Boundaries

- Routes own HTTP concerns and validation.
- Controllers coordinate authorization and domain work.
- Models persist data with parameterized SQL and coordinate database transactions.
- The matching engine accepts plain objects. The recommendation service combines exact matching and embedding similarity.
- Existing résumé downloads use the private local or S3-compatible storage adapter through an owner-checked route.
- `college_id` scopes authenticated user and project operations. Related resources also check ownership or membership.

## Data model

```mermaid
erDiagram
  COLLEGES ||--o{ USERS : contains
  USERS ||--|| STUDENT_PROFILES : has
  STUDENT_PROFILES ||--o{ STUDENT_SKILLS : lists
  SKILLS ||--o{ STUDENT_SKILLS : classifies
  USERS ||--o{ PROJECTS : owns
  COLLEGES ||--o{ PROJECTS : contains
  PROJECTS ||--o{ PROJECT_SKILLS : needs
  SKILLS ||--o{ PROJECT_SKILLS : classifies
  PROJECTS ||--o| TEAMS : forms
  TEAMS ||--o{ TEAM_MEMBERS : contains
  STUDENT_PROFILES ||--o{ TEAM_MEMBERS : joins
  STUDENT_PROFILES ||--o{ APPLICATIONS : submits
  PROJECTS ||--o{ APPLICATIONS : receives
  TEAMS ||--o{ TASKS : tracks
  USERS ||--o{ NOTIFICATIONS : receives
```

## Security baseline

- Passwords are hashed with bcrypt cost 12.
- JWTs are short payloads signed with a deployment secret.
- Every SQL call uses positional parameters.
- The former résumé upload returns HTTP 410. Students add skills manually or review suggestions from linked sources.
- Owner-only and resource-ownership checks are performed server-side.
