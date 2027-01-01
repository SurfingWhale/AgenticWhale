# Lead Routing

**Status:** Proposed (built on a branch, not live) · **Last reviewed:** 2026-12-26

Every site's leads come through one door, AgenticWhale, and land in one place, SalesPal. AgenticWhale decides where an event goes and refuses what should not arrive. It stores nothing.

## Roles

| Part | Job |
|---|---|
| A site (UNTMD Sports, Visufavor, portfolio, BeUntamed, Nobe Pawdel, Excelsio) | Its form, its honeypot, its own server route `/api/lead` that signs and sends |
| **AgenticWhale** `POST /api/leads` | Checks the sender, the time, the shape, spam and how often, then routes |
| SalesPal `POST /api/inbound` | Checks AgenticWhale's signature and the shape again, keeps the lead in `inbound_leads` |
| SalesPal app | Imports each new lead into the main guild (or Pribadi), shows the latest in **Lead masuk dari situs** |
| CraftLeadTree | Not a lead source. It is the ops board: it receives SalesPal's `invoice.paid` and `quote.accepted` as work items |
| FinWhale | Bookkeeping. Receives paid invoices later (below) |
| Vibing Director | The universal skill `skills/lead-intake`: how a site sends, how an app receives |

```text
visitor ─ form ─> site /api/lead ──signed (site secret)──> AgenticWhale /api/leads
                                                             │ verify · validate v1 · spam · rate limit
                                                             └─signed (SalesPal secret)─> SalesPal /api/inbound
                                                                                            └─> inbound_leads ─> Leads
```

## The contract

- **Envelope:** `{ kind: "lead", id, lead }`. `id` is the site's own id for this submission (8–64 of `A-Z a-z 0-9 _ -`). Sending the same `id` twice gives one lead.
- **The lead:** schema v1 from the leads standard (`creative-hub/standards/leads.md` §3): `v`, `site`, `siteUrl`, `contact{name, email|whatsapp, business}`, `offer`, `answers`, `attribution`, `account`. `createdAt` and `status` are set by SalesPal.
- **Signature:** HMAC-SHA256 of `${unixSeconds}.${rawBody}`, headers `X-AW-Site`, `X-AW-Timestamp`, `X-AW-Signature: v1=<hex>`. Older than five minutes is refused.
- **Visitor address:** the site passes the visitor's IP in `X-AW-Client-IP`, for the rate limit only. It is not stored or passed on.
- **Answers:** `202` routed (or caught as spam, answered the same so a bot learns nothing), `400` bad shape, `401` bad signature, `403` a site sending another site's lead, `429` too many, `502` SalesPal refused or is down, `503` a secret is not set.

## Secrets

| Where | Variable | Value |
|---|---|---|
| AgenticWhale | `AW_SITE_SECRET_<SITE>` (e.g. `AW_SITE_SECRET_UNTMD_SPORTS`, `…_PORTFOLIO`, `…_VISUFAVOR`) | one random value per site, 32+ characters |
| Each site | `AGENTICWHALE_SITE_SECRET` | the same value as its line above |
| Each site | `AGENTICWHALE_URL` (optional) | defaults to `https://agentic-whale.vercel.app/api/leads` |
| AgenticWhale | `SALESPAL_INBOUND_SECRET` | one random value |
| SalesPal | `AGENTICWHALE_INBOUND_SECRET` | the same value |
| AgenticWhale | `SALESPAL_INBOUND_URL` (optional) | defaults to `https://salespal-alpha.vercel.app/api/inbound` |

A site whose secret is missing gets `503` and keeps working: each site still saves or shows the lead the way it did before.

## Status

`GET /api/leads` only says the door exists. Which sites and routes are set up is on the owner's dashboard (`GET /api/status`, login required).

## Lead counts on the dashboard

AgenticWhale asks SalesPal `GET /api/agentic/status`, signed with `SALESPAL_INBOUND_SECRET` over the text `GET /api/agentic/status`. SalesPal answers counts only (last 24 hours, last 7 days, per site, time of the last lead), never names or contacts. Code: `gateway/sources.mjs` here, `lib/intake/status.mjs` in SalesPal.

## Limits

- The rate limit lives in each instance's memory: it stops a burst, not a slow flood across many instances. Moving the counters to a store is the next step if spam gets through.
- The older path, where Visufavor's browser writes straight to SalesPal's Firestore, stays open until Visufavor's switch is live. Then the public `create` in SalesPal's rules can close.

## Later: paid invoices to FinWhale (Proposed, not built)

SalesPal already publishes `invoice.paid` to its `opsOutbox`. The same event goes to AgenticWhale as `{ kind: "invoice.paid", id, invoice: { number, client, amount, paidAt, account } }`, and AgenticWhale routes it to FinWhale. FinWhale keeps it in its inbox as a **draft** entry (debit the bank account named on the invoice, credit income), never straight into the books, following the [AI access pattern](/03_ARCHITECTURE/AI_ACCESS_PATTERN) rule "bulk data waits in an inbox". The owner approves it in FinWhale. Nothing reaches FinWhale until that route and FinWhale's inbox exist.
