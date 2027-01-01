# AgenticWhale

**The owner's door to every SurfingWhale project: a private dashboard, the lead gateway, and the knowledge library behind them.**

Live at `agentic-whale.vercel.app` (owner login). Installable as an app (PWA).

## The app

| Part | Where | What it does |
|---|---|---|
| Dashboard | `/` | Each app's health, live news from Sales Pal (leads in), FinWhale (up, AI connector) and Vibing Director (skills, last update), which sites can send leads, which secrets are still missing |
| Library | `/library` and the docs | Vision, architecture, decisions, experiments |
| Lead door | `POST /api/leads` | Signed leads from every site, checked and routed to SalesPal ([Lead Routing](docs/03_ARCHITECTURE/LEAD_ROUTING.md)) |
| Nahkoda | `/` (Fokus hari ini) and `POST /api/mcp` | His goals, the one focus he pinned and a progress log; ranks what to do next with reasons, for the dashboard and for any AI over MCP ([Nahkoda](docs/03_ARCHITECTURE/NAVIGATOR.md)) |
| Login | `/login` | Owner only: password, or Face ID once added on the dashboard ([Security](docs/03_ARCHITECTURE/SECURITY.md)) |

```text
middleware.js        owner gate for every page and file
auth/                session cookie and the public-path list
api/                 Vercel functions: leads, status, focus, mcp, oauth/*, auth/*
store/               private key-value store (Upstash Redis), memory store for tests
navigator/           goals, log, focus ranking, drift check, GitHub signals
mcp/                 the MCP server and its tools
gateway/             lead routing, signatures, rate limits, the app list (apps.mjs), live news (sources.mjs)
docs/                VitePress: dashboard (index.md), library, theme, PWA files in public/
scripts/             CSP check after build, local preview server
test/                node --test
```

Run it locally:

```bash
npm ci
npm test
npm run build
AW_ADMIN_PASSWORD='at-least-12-chars' AW_SESSION_SECRET="$(openssl rand -hex 32)" npm run preview
```

Vercel environment variables are listed in [Security](docs/03_ARCHITECTURE/SECURITY.md#secrets). Add or rename a project in `gateway/apps.mjs`.

> Build a system where data, tools, and specialized agents help businesses operate better.

**Repository type:** Owner app, lead gateway, and knowledge library  
**Status:** Dashboard and lead door built; the wider platform is still exploration  
**Owner:** SurfingWhale

---

## Why this repository exists

AgenticWhale documents the long-term direction, technical learning, experiments, and architectural decisions behind a modular agentic business system.

It is not the monorepo for every product's source code. Each application remains independently developed and deployed in its own repository. AgenticWhale records how those products may connect to shared infrastructure, knowledge, and agents.

## North Star

Create an extensible platform that can:

1. Store and organize business data, documents, media, and knowledge.
2. Run specialized agents in controlled, isolated environments.
3. Orchestrate workflows across agents and business applications.
4. Connect to external tools and services through APIs, MCP, and other integrations.
5. Keep humans in control of sensitive or consequential actions.
6. Improve business productivity, decision-making, and delivery.

## Ecosystem

| Product / system | Responsibility | Relationship to AgenticWhale |
|---|---|---|
| AgenticWhale | Shared agentic infrastructure, knowledge, and orchestration | Platform vision |
| Vibing Director | Technical skills and code templates for building with AI | The "how" to this library's "why" |
| CraftWhale | Creative and content operations | Potential business application |
| SalesPal | Sales CRM and client workflow | Potential business application |
| SurfingWhale Finance | Personal finance management | Potential business application |

These are current project directions, not claims that integrations already exist. What has been tested is in `docs/07_EXPERIMENTS/`.

## Knowledge map

- `01_VISION/` — mission, principles, intended outcomes
- `02_GOALS_AND_ROADMAP/` — goals, milestones, priorities
- `03_ARCHITECTURE/` — system concepts and architecture
- `04_AGENT_LIBRARY/` — agent roles, responsibilities, boundaries
- `05_BUSINESS_ECOSYSTEM/` — product landscape and integration ideas
- `06_RESEARCH/` — technology research and comparisons
- `07_EXPERIMENTS/` — practical tests and findings
- `08_DECISIONS/` — architecture decision records

## Evidence labels

Every meaningful technical or product claim should be labeled:

- **Verified** — tested directly or supported by reliable evidence.
- **Proposed** — a design direction, not yet implemented or validated.
- **Exploring** — an open question or research topic.
- **Deprecated** — no longer recommended; retain context where useful.

Do not describe proposed capabilities as implemented features.

## Working rules

1. Prefer small, documented experiments over premature infrastructure.
2. Record the problem before selecting a technology.
3. Keep product source code in its own repository. The exception is shared routing between products, such as the lead door.
4. Avoid committing credentials, tokens, private customer data, or sensitive business records.
5. Document trade-offs, costs, failure modes, and operational responsibilities.
6. Keep the business outcome visible: the system exists to improve real work, not to accumulate technology.

## Current state

The owner dashboard, login and lead door are built (see [Security](docs/03_ARCHITECTURE/SECURITY.md)). The wider platform (shared agent runtime, NAS, cross-product orchestration) is still at the concept and research stage and should not be assumed to exist until it is implemented and verified.

One small piece of orchestration is being built: the lead door, `POST /api/leads` (`api/`, `gateway/`, tests in `test/`). Sites send their leads here and AgenticWhale routes them to SalesPal. See `docs/03_ARCHITECTURE/LEAD_ROUTING.md` and ADR-0003. It is **Proposed** until it runs in production.

## First milestone

Establish a clear, testable architecture for:

- data and storage;
- agent runtime and isolation;
- orchestration and scheduling;
- knowledge and memory;
- integrations;
- security, permissions, and human approval.

See `02_GOALS_AND_ROADMAP/ROADMAP.md`.
