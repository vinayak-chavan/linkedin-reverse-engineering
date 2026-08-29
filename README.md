# LinkedIn Profile API

A hosted API that accepts a LinkedIn profile URL and returns structured JSON
(name, headline, location, about, experience, education, skills,
certifications, languages, and profile images).

It does **not** use a browser or any browser-automation tool at request
time. It talks directly to LinkedIn's own internal "Voyager" endpoints - the
same undocumented REST API `linkedin.com` itself calls from the browser
after you log in - authenticated with a real logged-in session's cookies.

---

## Table of contents

- [How it works (approach)](#how-it-works-approach)
- [Setup](#setup)
- [Running locally](#running-locally)
- [Running with Docker](#running-with-docker)
- [Deploying publicly over HTTPS](#deploying-publicly-over-https)
- [API documentation](#api-documentation) (incl. [Swagger / OpenAPI](#interactive-docs-swagger--openapi))
- [Known limitations](#known-limitations)
- [Security notes](#security-notes)

## How it works (approach)

1. **Authentication.** LinkedIn's web app authenticates its internal API
   calls with two cookies set at login: `li_at` (session token) and
   `JSESSIONID` (also echoed back as a `csrf-token` request header). Instead
   of automating the login form (fragile - CAPTCHA, 2FA, device
   checkpoints - and firmly in "browser automation" territory), an operator
   logs in **once** in a normal browser and copies these two cookie values
   out of DevTools into environment variables. The server reads them at
   startup and attaches them to every outbound request. No login flow, no
   browser, no headless Chrome runs as part of this service.

2. **Resolving the input.** `src/utils/linkedinUrl.ts` extracts LinkedIn's
   canonical "public identifier" (the slug in `/in/<this>/`) from whatever
   the caller passed in - a full URL, a bare `linkedin.com/in/...` path, or
   even just the slug itself.

3. **Fetching data.** `src/services/linkedin/voyagerClient.ts` calls the
   same endpoint LinkedIn's own profile page loads to render itself. Note
   that most public write-ups of this API (and this project's own first
   draft) point at `GET /voyager/api/identity/profiles/{id}/profileView` -
   **that endpoint is dead** (confirmed live while building this: it
   returns `410 Gone`). LinkedIn has moved to a REST "decoration" query on
   a newer `dash` resource instead:

   | Endpoint | Purpose |
   |---|---|
   | `GET /voyager/api/identity/dash/profiles?q=memberIdentity&memberIdentity={id}&decorationId=com.linkedin.voyager.dash.deco.identity.profile.FullProfileWithEntities-93` | Everything in one call: name, headline, location, about, photos, experience, education, certifications, languages, honors, skills |
   | `GET /voyager/api/identity/profiles/{id}/profileContactInfo` | Optional bonus: email/websites, if visible |

   `decorationId` is the key piece: it tells LinkedIn's backend which
   nested entities to inline into the response, and `FullProfileWithEntities`
   is the one that matches what the profile page itself requests. This was
   found by testing several candidate endpoints live against a real
   session and inspecting the actual response shape rather than assuming
   a write-up was still current - see "Known limitations" below for what
   that testing did and didn't confirm.

   Required headers (reverse-engineered by inspecting what the LinkedIn web
   app itself sends): `Cookie` (the two session cookies), `csrf-token`
   (equal to the `JSESSIONID` value, quotes included), `x-restli-protocol-version:
   2.0.0`, `x-li-lang: en_US`, `accept:
   application/vnd.linkedin.normalized+json+2.1`, and a realistic
   `User-Agent`/`Referer`.

4. **Parsing the response.** Like the old endpoint, this one doesn't come
   back as neat nested JSON - it's a *normalized graph*: a flat `included`
   array holding every entity referenced anywhere in the response (the
   profile itself, positions, education, certifications, ...), each tagged
   with a `$type` like `com.linkedin.voyager.dash.identity.profile.Position`
   and an `entityUrn`. Some fields (company/school/location/industry names)
   are only given as a separate `...Urn` reference rather than inlined, so
   `src/services/linkedin/profileNormalizer.ts` also builds a `urn ->
   entity` map and resolves those by lookup. It scans `included` by
   matching each entity's final `$type` segment ("Position", "Education",
   "Skill", ...) rather than trying to walk LinkedIn's reference-graph
   paths in `data` (those paths are the part that drifts most between
   LinkedIn schema revisions; scanning by type proved resilient across both
   the old and new schema during testing).

5. **Protecting the LinkedIn session.** Every outbound call is serialized
   and spaced out through `src/services/linkedin/requestGate.ts`
   (configurable minimum interval + jitter) instead of firing concurrently,
   and successful responses are cached in-memory
   (`src/utils/cache.ts`, default 1h TTL) so repeat lookups for the same
   profile don't re-hit LinkedIn at all. This is the single account whose
   session cookie is powering the whole public API, so protecting its rate
   budget matters more here than in a typical scraper.

## Setup

### Prerequisites

- Node.js >= 20
- A LinkedIn account you're comfortable using for this (its session cookie
  is what authenticates every request the server makes)

### 1. Get your LinkedIn session cookies

1. Log into [linkedin.com](https://www.linkedin.com) in a normal desktop
   browser.
2. Open DevTools → **Application** (Chrome/Edge) or **Storage** (Firefox) →
   **Cookies** → `https://www.linkedin.com`.
3. Copy the value of:
   - `li_at`
   - `JSESSIONID` - **keep the surrounding double quotes**, e.g.
     `"ajax:1234567890123456789"`.

These act as a long-lived password for that account inside this service.
Treat them like a secret; never commit them.

### 2. Configure environment variables

```bash
cp .env.example .env
```

Fill in `.env`:

```
LINKEDIN_LI_AT=<the li_at value>
LINKEDIN_JSESSIONID="<the JSESSIONID value, quotes included>"
API_KEYS=<a long random string clients must send as x-api-key>
```

`API_KEYS` is optional but strongly recommended once deployed publicly -
see [Security notes](#security-notes) for why.

### 3. Install and run

```bash
npm install
npm run dev        # http://localhost:3000, auto-reload
```

## Running locally

```bash
npm run build
npm start
```

Useful scripts:

```bash
npm run typecheck   # tsc --noEmit
npm run lint         # eslint
npm test             # vitest (unit + route-level integration tests, all mocked - no live LinkedIn calls)
```

## Running with Docker

```bash
docker build -t linkedin-profile-api .
docker run --rm -p 3000:3000 --env-file .env linkedin-profile-api
```

The image is a multi-stage build: compiles TypeScript, then ships only
production dependencies + compiled JS in a non-root Alpine runtime with a
built-in `HEALTHCHECK` hitting `/healthz`.

## Deploying publicly over HTTPS

Any container host works; three easy options:

**Render**
1. New → Web Service → connect the repo (or "Deploy an existing image").
2. Environment: Docker. Render builds the `Dockerfile` automatically.
3. Add the env vars from `.env.example` under Environment.
4. Render provisions a `https://<service>.onrender.com` URL automatically -
   nothing else to configure for HTTPS.

**Fly.io**
```bash
fly launch --no-deploy          # generates fly.toml from the Dockerfile
fly secrets set LINKEDIN_LI_AT=... LINKEDIN_JSESSIONID='"ajax:..."' API_KEYS=...
fly deploy
```
Fly terminates TLS for you at `https://<app>.fly.dev`.

**Railway**
1. New Project → Deploy from GitHub repo (Dockerfile is auto-detected).
2. Add the same env vars under Variables.
3. Railway assigns a public HTTPS domain under Settings → Networking.

Whichever host you use: set every variable from `.env.example` there, and
never in the repo.

## API documentation

### Interactive docs (Swagger / OpenAPI)

The full API is documented as an OpenAPI 3.0 spec, hand-authored in
[`src/docs/openapiSpec.ts`](src/docs/openapiSpec.ts) and served by the
running app itself - always in sync with the code, no separate build step:

| | |
|---|---|
| **Swagger UI** (interactive, try-it-out) | `GET /docs` |
| **Raw OpenAPI 3.0 JSON** (for Postman/Insomnia import, codegen, etc.) | `GET /openapi.json` |

Once running locally: [http://localhost:3000/docs](http://localhost:3000/docs).
On a deployment: `https://<your-host>/docs`.

The manual reference below covers the same endpoints for anyone reading
this file without a running instance handy.

### `GET /healthz`

Liveness check, no auth required.

```json
{ "status": "ok" }
```

### `GET /api/v1/profile?url=<linkedin profile url>`

`url` accepts a full profile URL (`https://www.linkedin.com/in/jane-doe/`),
a bare path (`linkedin.com/in/jane-doe`), or just the slug (`jane-doe`).

**Headers**
| Header | Required | Description |
|---|---|---|
| `x-api-key` | If `API_KEYS` is configured | Must match one of the configured keys |

**Response `200`**

```json
{
  "data": {
    "publicIdentifier": "jane-doe",
    "profileUrl": "https://www.linkedin.com/in/jane-doe/",
    "name": { "first": "Jane", "last": "Doe", "full": "Jane Doe" },
    "headline": "Senior Software Engineer at Acme",
    "location": "San Francisco, California",
    "about": "Building things at the intersection of X and Y.",
    "industry": "Software Development",
    "profileImages": [{ "url": "https://media.licdn.com/dms/image/.../400_400.jpg", "width": 400 }],
    "backgroundImages": [],
    "experience": [
      {
        "title": "Senior Software Engineer",
        "companyName": "Acme Corp",
        "location": "San Francisco, CA",
        "description": "Working on the platform team.",
        "startDate": { "month": 3, "year": 2022 },
        "endDate": null,
        "isCurrent": true
      }
    ],
    "education": [
      {
        "schoolName": "State University",
        "degreeName": "B.S.",
        "fieldOfStudy": "Computer Science",
        "grade": null,
        "activities": null,
        "description": null,
        "startDate": { "month": null, "year": 2015 },
        "endDate": { "month": null, "year": 2019 }
      }
    ],
    "skills": ["TypeScript", "Node.js"],
    "certifications": [
      { "name": "Certified Kubernetes Administrator", "authority": "CNCF", "licenseNumber": null, "startDate": { "month": null, "year": 2023 }, "endDate": null }
    ],
    "languages": [{ "name": "Spanish", "proficiency": "Professional working proficiency" }],
    "honors": [{ "title": "Dean's List", "issuer": "State University", "description": null }],
    "contactInfo": null,
    "fetchedAt": "2026-08-29T12:00:00.000Z"
  }
}
```

A `X-Cache: HIT|MISS` response header indicates whether this came from the
in-memory cache or a fresh LinkedIn call.

**Error responses**

All errors share this shape:

```json
{ "error": { "code": "INVALID_PROFILE_URL", "message": "..." } }
```

| HTTP status | `code` | Meaning |
|---|---|---|
| 400 | `INVALID_PROFILE_URL` | `url` is missing or isn't a LinkedIn `/in/` profile URL |
| 401 | `UNAUTHORIZED` | Missing/invalid `x-api-key` (only when `API_KEYS` is configured) |
| 404 | `PROFILE_NOT_FOUND` | LinkedIn returned 404 for that identifier (removed, or not visible to this session) |
| 429 | `LINKEDIN_RATE_LIMITED` | LinkedIn is throttling/blocking this session right now - back off and retry later. Also returned when a LinkedIn request times out with no response at all, which is how this account's session actually manifested throttling during testing (see limitations) |
| 429 | `TOO_MANY_REQUESTS` | You've exceeded this API's own rate limit (30 req/min/IP by default) |
| 502 | `LINKEDIN_SESSION_EXPIRED` | The configured `li_at`/`JSESSIONID` are no longer valid - refresh them |
| 502 | `PROFILE_PARSE_ERROR` | LinkedIn's response didn't match the expected schema (see limitations below) |
| 502 | `LINKEDIN_UPSTREAM_ERROR` | Any other unexpected LinkedIn error status |
| 500 | `INTERNAL_ERROR` | Unhandled server error |

## Known limitations

- **This is an unofficial, unsupported API.** LinkedIn does not publish or
  support the Voyager endpoints this service calls. LinkedIn's Terms of
  Service prohibit automated scraping; using this against an account you
  don't control, at any real scale, or in production for anything other
  than this evaluation is at your own risk and could get the underlying
  account rate-limited, checkpointed, or banned.
- **Schema drift, and what was actually verified live.** Voyager's response
  shapes are undocumented and change without notice - this project's first
  draft targeted the old `profileView` endpoint from most public write-ups,
  and it turned out to be dead (`410 Gone`, confirmed live). The
  `FullProfileWithEntities` endpoint and the `Profile`/`Position`/
  `Education`/`Company`/`School`/`Geo`/`Industry` field mappings in
  `profileNormalizer.ts` were checked against real, live-captured API
  responses (not just assumed from memory) while building this. The
  `Certification`/`Language`/`Honor`/`Skill` mappings, however, follow the
  same naming convention observed on the confirmed entities but were
  **not** verified against a populated example - both public profiles used
  for testing had those sections empty, so if LinkedIn names those fields
  slightly differently, that specific field comes back `null` rather than
  populated (it fails soft: `profileNormalizer.ts`'s `str()`/`num()`
  helpers return `null` on anything unexpected instead of throwing, and a
  distinct `PROFILE_PARSE_ERROR` is thrown only if the core `Profile`
  entity itself can't be found at all - a full schema break fails loudly
  and specifically rather than silently returning garbage). If you hit
  this, the fix is to fetch a profile that has that section populated and
  adjust the relevant `build*()` function's field names to match.
- **GraphQL migration.** LinkedIn has also been progressively moving parts
  of Voyager to a `/voyager/api/graphql` surface with persisted-query
  hashes that rotate frequently. The REST-style `dash/profiles` decoration
  endpoint this project settled on was confirmed working at time of
  writing, but LinkedIn could retire it the same way it retired
  `profileView`; migrating to the GraphQL surface would mean tracking those
  query-id hashes instead.
- **LinkedIn throttles by silently stalling connections, not just clean
  status codes.** While testing this against a real session, a burst of a
  handful of requests in quick succession (from an ad-hoc debug script
  outside the app's normal request spacing) was enough for LinkedIn to
  start letting connections hang until they timed out, rather than
  returning an explicit `429`/`999`. The app treats any such network-level
  failure the same as an explicit rate-limit response (see the
  `LINKEDIN_RATE_LIMITED` row above) rather than surfacing it as an opaque
  500, but there's no way to distinguish "temporarily throttled" from "this
  will keep happening" other than waiting and retrying. Always test
  through the app itself (which spaces requests via `requestGate.ts`), not
  with rapid manual/ad-hoc calls against the raw endpoint.
- **Visibility is scoped to the logged-in account.** Results reflect what
  the configured account can see (respecting the target's privacy
  settings, connection degree, and any "who can see this" limits) - not
  necessarily everything on the public page.
- **No CAPTCHA / checkpoint / 2FA handling.** If LinkedIn challenges the
  session (unusual activity, security checkpoint), the configured cookies
  stop working until an operator logs in again in a browser and refreshes
  `LINKEDIN_LI_AT` / `LINKEDIN_JSESSIONID`. There's no automatic recovery
  by design - anything that could "solve" that automatically is exactly the
  kind of automation this project avoids.
- **Single-session throughput.** All requests share one LinkedIn session
  and are intentionally serialized with spacing (see `requestGate.ts`), so
  this does not scale to high request volumes without using multiple
  accounts/sessions, which is out of scope here.
- **Restricted profiles.** Private profiles, or profiles outside what the
  configured account can view, return `404 PROFILE_NOT_FOUND` even though
  they exist.

## Security notes

- `.env` is git-ignored; only `.env.example` (placeholders) is committed.
- Set `API_KEYS` before exposing this publicly - without it, anyone who
  finds the URL can spend down your LinkedIn session's rate-limit budget
  (a startup warning is logged if it's left unset).
- The logger (`src/utils/logger.ts`) redacts cookie/API-key values from
  structured logs.
- If `li_at`/`JSESSIONID` ever leak, log out of that LinkedIn session
  everywhere (or change the account's password) to invalidate them, then
  generate fresh values.
