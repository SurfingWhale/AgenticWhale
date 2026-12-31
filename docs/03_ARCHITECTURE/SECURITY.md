# Security

**Status:** Verified locally and on a preview deployment · **Last reviewed:** 2026-12-26

AgenticWhale is the owner's door to every project. Only the owner gets in. The one public part is the lead door, which only signed requests from his own sites can use.

## Who can open what

| Path | Who | Protection |
|---|---|---|
| Dashboard `/`, the library, every doc, `/assets/*` | Owner only | `middleware.js` checks the session cookie before any page or file is served |
| `GET /api/status` | Owner only | The middleware, then the function checks the session again. It asks Sales Pal for lead counts with a signed request (`SALESPAL_INBOUND_SECRET`), FinWhale only whether it answers, GitHub for Vibing Director's skills |
| `POST /api/leads` | His sites' servers | HMAC signature per site, 5-minute window, schema v1, spam check, rate limits ([Lead Routing](/03_ARCHITECTURE/LEAD_ROUTING)) |
| `GET /api/leads` | Anyone | Says only that the door exists |
| `/login`, `/api/auth/*`, `/offline`, icons, manifest, `sw.js`, `robots.txt` | Anyone | Contain nothing private |

The public list lives in one place, `auth/gate.mjs`. Anything not on it needs the session.

## Login

- One owner, one password: `AW_ADMIN_PASSWORD` (12+ characters) in Vercel.
- The session is a cookie `aw_session` signed with `AW_SESSION_SECRET` (32+ characters): `HttpOnly`, `Secure`, `SameSite=Lax`, valid 7 days.
- Five tries per address per 15 minutes, right or wrong. The rate limit is per instance (see Limits).
- Login and logout only accept requests from this site's own pages (Origin check).
- After login it only goes to a path on this site, never to another address.
- If either secret is missing or too short, nobody can log in. It fails closed.
- Logging out clears the cookie and the browser's cache and storage for the site.

To log everyone out at once, change `AW_SESSION_SECRET` in Vercel and redeploy.

## Headers (vercel.json)

- `Content-Security-Policy`: scripts only from this site plus the hashes of VitePress's two small inline scripts. `npm run build` fails if a new inline script appears that the policy doesn't allow.
- `Strict-Transport-Security`, `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`.
- `X-Robots-Tag: noindex` and `robots.txt` keep it out of search engines.

## Secrets

All in Vercel → agentic-whale → Settings → Environment Variables. None in the repository; `.env*` is ignored by git.

| Variable | For | Needed before |
|---|---|---|
| `AW_ADMIN_PASSWORD` | Owner login | Merging this change, or the dashboard is locked for everyone |
| `AW_SESSION_SECRET` | Signing the session | Same |
| `SALESPAL_INBOUND_SECRET` | Lead route to SalesPal | Leads can flow |
| `AW_SITE_SECRET_<SITE>` | One per site that sends leads | That site can send |
| `AW_GITHUB_TOKEN` | Read-only GitHub token (fine-grained, Contents: read, only `vibing_director`) for the dashboard's Vibing Director card | Optional |

The dashboard lists which ones are still missing, by name only.

## Dependencies

`npm audit` reports 0 issues. VitePress 1.6.4 pins Vite 5, which has advisories for its dev server; `package.json` overrides Vite to 6.4.6. The production site is static files plus three small functions, so the dev server never runs there.

## Limits

- The login and lead rate limits live in each instance's memory. They stop a burst, not a slow attack spread over many instances. A shared store (Upstash, Firestore) is the next step if that ever matters.
- One password, no second factor. Fine for one owner; add a second factor before anyone else gets an account.
- The service worker keeps visited pages for offline use on the owner's device. Logout clears them.
- The GitHub repository is public, so the docs' content is readable on GitHub even though the site is locked. Make the repository private if the library should stay private.
