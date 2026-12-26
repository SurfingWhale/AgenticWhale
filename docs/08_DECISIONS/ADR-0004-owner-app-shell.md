# ADR-0004: AgenticWhale is an owner-only app with one public door

- **Status:** Accepted
- **Date:** 2026-12-26
- **Context:** AgenticWhale was a public documentation site. It now routes leads and should show the state of every project, which is private.
- **Decision:** the whole site sits behind an owner login enforced by Vercel Routing Middleware. The dashboard at `/` shows each app's health and which lead secrets are set. The library moves to `/library`. Only `POST /api/leads`, protected by per-site signatures, stays public. The app is installable as a PWA.
- **Basis:** the owner, 2026-12-26: "biar dia aman dan jadi apps".
- **Alternatives considered:** Vercel's own deployment protection for production (would also block the sites' lead requests); a separate dashboard app (two deployments to keep in step); Google sign-in (more moving parts for one user).
- **Consequences:** `AW_ADMIN_PASSWORD` and `AW_SESSION_SECRET` must be set before this goes live, or nobody can open the site.
- **Risks:** one password and no second factor; in-memory rate limits. See [Security](/03_ARCHITECTURE/SECURITY).
- **Review trigger:** a second person needs access, or a failed login flood shows up in the logs.
