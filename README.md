# SyncSpace

SyncSpace helps college students discover worthwhile campus projects and find teammates whose skills, availability, and interests fit the work. Every recommendation is explainable: students see the score components, missing skills, and why a project ranked where it did.

![SyncSpace recommendation dashboard showing an expanded match breakdown](docs/screenshots/recommendation-breakdown.png)

## What is included

- One account for project discovery, applications, project publishing, and applicant review
- Google Sign-In with server-verified exact-domain restriction support
- Editable student profiles, skill proficiency, interests, and weekly availability
- GitHub skill sync with manual add and remove controls and optional LinkedIn evidence
- GitHub (OAuth, public repositories only) and LinkedIn data-export import that suggest evidence-backed skills for review ([Phase 18](docs/phases/phase-18-profile-intelligence.md))
- Project creation, filtering, deadlines, required skills, and preferred skills
- Explainable project recommendations with a weighted score breakdown
- Complementary teammate ranking based on uncovered project skills
- Application review with transactional team creation and capacity enforcement
- Creator dashboard, project publishing, and ownership-protected browser accept/reject controls
- Live student application tracking and dynamic accessible-team navigation
- Team workspace with membership, progress, tasks, assignments, and notifications
- Responsive React interface with a built-in demo data adapter

## Stack

- React 19, React Router, Vite, Manrope, and Lucide icons
- Express 5 with Zod validation, JWT, bcrypt, and Multer
- PostgreSQL with numbered SQL migrations and parameterized queries
- Node's test runner, Vitest, Testing Library, and Supertest
- pnpm workspace with one client and one API service

The detailed system boundaries and data model are in [docs/architecture.md](docs/architecture.md). Each build phase has its own record in [docs/phases](docs/phases/README.md).

## Quick start: interactive demo

The client defaults to demo mode during development (`vite`), so the complete interface can be explored without PostgreSQL. Production builds default to the live API; set `VITE_DEMO_MODE=true` to build a demo.

```bash
pnpm install
pnpm dev:client
```

Open `http://localhost:5173`. Use any valid-looking email and a password of at least eight characters, or use a seeded identity such as:

- Student: `isha@northstar.edu` / `demo1234`
- Project owner: `arjun@northstar.edu` / `demo1234`

Demo changes are kept in the browser's local storage. Set `VITE_DEMO_MODE=false` in `client/.env` to use the real API.

## Full local setup

Requirements: Node.js 20+, pnpm 11+, and PostgreSQL.

```bash
cp .env.example .env
createdb syncspace
pnpm install
pnpm db:migrate
pnpm db:seed
pnpm dev
```

The client runs at `http://localhost:5173`; the API runs at `http://localhost:4000`. Copy the root environment values into `server/.env` if your process manager does not load the workspace-root `.env` file.

For Windows PowerShell, use `Copy-Item .env.example .env` instead of `cp`.

## Matching model

Project recommendations are deterministic. Each project gets a rule-based fit score (`match.score`) with four independently visible components:

```text
match.score = 50% required-skill overlap
            + 20% preferred-skill overlap
            + 15% domain/interest alignment
            + 15% availability vs. weekly commitment
```

Components that do not apply (for example, a project with no preferred skills) are left out and the remaining weights are re-normalized.

Recommendations are ranked by a hybrid score (`recommendation.finalScore`), which is also the headline percentage in the UI:

```text
skillScore  = 0.7 × required-skill overlap + 0.3 × preferred-skill overlap
cosineScore = max(0, cosine(student profile embedding, project description embedding))
finalScore  = SKILL_SCORE_WEIGHT × skillScore + COSINE_SCORE_WEIGHT × cosineScore   (default 0.5 / 0.5)
```

Required skills carry more weight than preferred skills. When either embedding is unavailable or the models differ, the headline score uses skill overlap alone. The response also includes the skills already covered, the student's skill gaps, and eligibility reasons. Teammate ranking favors candidates who add skills the current team still lacks, using availability to break ties. The pure scoring module is isolated from PostgreSQL so it can be audited and unit-tested directly.

## Commands

| Command | Purpose |
|---|---|
| `pnpm dev` | Run the client and API together |
| `pnpm dev:client` | Run only the Vite client |
| `pnpm dev:server` | Run only the Express API |
| `pnpm test` | Run API and UI tests |
| `pnpm build` | Create the production client bundle |
| `pnpm db:migrate` | Apply pending PostgreSQL migrations |
| `pnpm db:seed` | Seed colleges, users, skills, and projects |

## Documentation

- [UCS503 course submission status](course-submission-status.md)
- [UCS503 project page source](docs/index.md)
- [LaTeX project proposal](project-proposal/main.tex)
- [Team journals](journals/README.md)
- [API examples](docs/api.md)
- [Architecture and data model](docs/architecture.md)
- [Visual design system](docs/design-system.md)
- [Verification and fidelity ledger](docs/qa.md)
- [Production deployment and operations runbook](docs/production-runbook.md)
- [College boundary decision](docs/tenant-boundary.md)
- [Phase-by-phase build record](docs/phases/README.md)

## Current deployment status

The public prototype is hosted on Appwrite Sites with its Express API on Render and PostgreSQL plus private object storage on Supabase. The repository includes the immersive landing, unified join/publish account, verified Thapar Google identity, explainable matching, owner lifecycle/application controls, protected teammate profiles/contacts, responsive dark mode, and tenant-scoped pilot administration through Phase 17. Production migration 006, administrator configuration, credential-rotation confirmation, and a fresh two-account public journey remain required before the 50-student pilot. See [the deployment status](docs/deployment-status.md) for the operational checklist.

## UCS503 semester-project structure

This repository also contains the deliverables required by the official UCS503 semester-project template. The deployed React and Express source remains at the repository root so existing Appwrite and Render paths continue to work; [code/README.md](code/README.md) is the course-facing source manifest. Documentation is published from `docs/`, technical journals live under `journals/`, and the proposal and staged reports use the required LaTeX folders.

After GitHub Pages is activated once for this repository, `.github/workflows/course-docs.yml` publishes the project documentation on every relevant change. The product deployment remains [syncspace.appwrite.network](https://syncspace.appwrite.network); GitHub Pages is the academic project page rather than the application host.
