# API guide

Base URL: `http://localhost:4000/api`

Fetch `GET /api/openapi.json` on the API host for the machine-readable OpenAPI 3.1 contract. It is public. The contract uses the origin serving the document and the `/api` base path. Its examples contain synthetic values.

Authenticated endpoints expect `Authorization: Bearer <token>`. Most responses use JSON. The contract also describes provider redirects, PDF downloads, multipart imports, and text metrics. Validation and authorization errors include an `error.message` field and may include details.

```json
{
  "error": {
    "message": "Validation failed",
    "details": { "formErrors": [], "fieldErrors": { "name": ["Enter a longer name"] } }
  }
}
```

## Authentication

When `AUTH_ALLOWED_EMAIL_DOMAIN` is configured, public password signup is disabled so an unverified address cannot bypass the institution boundary. Google Sign-In verifies the token signature, audience, expiration, `email_verified`, exact email domain, and Google Workspace hosted domain on the server.

```bash
curl -X POST http://localhost:4000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"new@northstar.edu","password":"strongpass","name":"New Student","department":"Computer Science","year":3}'

curl -X POST http://localhost:4000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"isha@northstar.edu","password":"demo1234"}'

# Send the credential returned by Google Identity Services.
curl -X POST http://localhost:4000/api/auth/google \
  -H "Content-Type: application/json" \
  -d '{"credential":"GOOGLE_ID_TOKEN"}'
```

Keep the returned `token` and send it as a bearer token in the examples below.

## Student profile and skills

```bash
curl http://localhost:4000/api/students/me \
  -H "Authorization: Bearer $TOKEN"

# Resolve a teammate through the stable user ID returned by project/team contacts.
curl http://localhost:4000/api/students/by-user/2 \
  -H "Authorization: Bearer $TOKEN"

curl -X PUT http://localhost:4000/api/students/1 \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"bio":"Frontend engineer interested in climate tools.","interests":["Climate Tech"],"availabilityHoursPerWeek":12}'

curl -X PUT http://localhost:4000/api/students/1/skills \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"skills":[{"skillId":3,"proficiency":5},{"skillId":2,"proficiency":4}]}'
```

Students can add canonical skills manually and review suggestions from public GitHub activity or a LinkedIn ZIP/CSV export. The separate LinkedIn sign-in integration lets students apply their name, profile photo, or both. A new résumé upload returns HTTP 410. Existing private PDFs can be downloaded by their owner with `GET /api/students/:id/resume`.

Teammate profiles expose campus collaboration fields such as department, bio, interests, availability, and skills to authenticated users in the same college. Email is included only for the profile owner, a project creator, or accepted collaborators who share a team with that person.

## Projects and recommendations

```bash
curl "http://localhost:4000/api/projects?domain=Climate%20Tech&skill=React" \
  -H "Authorization: Bearer $TOKEN"

curl "http://localhost:4000/api/recommendations/projects?skill=React&domain=Climate%20Tech&sort=deadline&limit=6" \
  -H "Authorization: Bearer $TOKEN"

curl -X POST http://localhost:4000/api/projects/1/apply \
  -H "Authorization: Bearer $TOKEN"

curl http://localhost:4000/api/applications \
  -H "Authorization: Bearer $TOKEN"
```

Discover filters the full eligible catalog before the result limit. `skill` matches a skill name or category substring and `domain` matches a domain exactly, both case-insensitively. The `domains` response lists all eligible domains independently of the active filters. `sort=match` is the default. Use `sort=deadline` for the earliest deadline first.

Project owners can inspect applicants and rank candidates who complement the current team:

```bash
curl "http://localhost:4000/api/projects?mine=true" \
  -H "Authorization: Bearer $OWNER_TOKEN"

curl http://localhost:4000/api/projects/1/applications \
  -H "Authorization: Bearer $OWNER_TOKEN"

curl http://localhost:4000/api/recommendations/teammates/1 \
  -H "Authorization: Bearer $OWNER_TOKEN"

curl -X PUT http://localhost:4000/api/applications/12 \
  -H "Authorization: Bearer $OWNER_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"status":"accepted"}'
```

Accepting the first applicant creates a team in the same database transaction. Later acceptances reuse that team, recheck capacity while locked, insert membership, and notify the applicant atomically.

## Team workspace and notifications

```bash
curl http://localhost:4000/api/teams \
  -H "Authorization: Bearer $TOKEN"

curl http://localhost:4000/api/teams/1 \
  -H "Authorization: Bearer $TOKEN"

curl -X POST http://localhost:4000/api/teams/1/tasks \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"title":"Draft the usability test","assignedTo":1,"status":"todo","dueDate":"2026-09-01"}'

curl -X PUT http://localhost:4000/api/tasks/4 \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"status":"in_progress"}'

curl http://localhost:4000/api/notifications \
  -H "Authorization: Bearer $TOKEN"

curl -X PUT http://localhost:4000/api/notifications/3/read \
  -H "Authorization: Bearer $TOKEN"
```

The browser client polls notifications. Workspace task updates use Socket.IO, with a REST refresh fallback when the socket is disconnected.

## Personal project administration

These endpoints require a freshly issued verified-account token whose exact normalized email is present in the server `ADMIN_EMAILS` allowlist. Results and mutations remain scoped to the token's `collegeId`.

```bash
curl http://localhost:4000/api/admin/projects \
  -H "Authorization: Bearer $ADMIN_TOKEN"

curl http://localhost:4000/api/admin/audit \
  -H "Authorization: Bearer $ADMIN_TOKEN"

curl -X DELETE http://localhost:4000/api/admin/projects/42 \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"confirmation":"Exact project title","reason":"Duplicate or non-viable pilot listing"}'
```

Admin deletion is permanent. The exact project title and an 8-500 character reason are mandatory, and the audit entry is written in the same transaction before the project and its cascaded workspace data are removed. A non-admin token receives HTTP 403; a project from another college is returned as not found.
