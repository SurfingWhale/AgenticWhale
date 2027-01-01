# Nahkoda (the navigator)

**Status:** Built on branch `claude/nahkoda`, tested with fakes and a local preview · Not yet tried from Claude against production  
**Last reviewed:** 2027-01-01

AgenticWhale keeps the owner's goals and tells him, or any AI he asks, what to work on next and why. The same answer shows on the dashboard ("Fokus hari ini") and comes back from the MCP tool `fokus_sekarang`.

```text
Fauzy ── "gw fokus ke mana?" ──> Claude / ChatGPT / Claude Code
                                     │ MCP (OAuth or owner key)
                                     ▼
                        agentic-whale.vercel.app/api/mcp
                          goals + pinned focus + log   (Upstash Redis, private)
                          app health + app news        (gateway/apps.mjs, sources.mjs)
                          open PRs + red main branches (GitHub, read-only)
```

## What it knows

| Thing | Where it lives | Who changes it |
|---|---|---|
| Goals: title, why, project, priority 1-3, status (aktif / ditahan / selesai), next step, deadline, source | Redis `aw:goals:doc`, versioned | He does, on the dashboard or by asking an AI (`ubah_tujuan`) |
| The one focus he pinned, until a date | Same document | `pasang_fokus` |
| Progress log: progress, decisions, notes | Redis `aw:log`, last 500 | `catat_progres` |
| Change history, for undo | Redis `aw:goals:history`, last 30 | automatic; `urungkan` |
| App health, app news, PRs, CI | Read live each time | nobody: read-only |

This repository is public, so goals are never committed here. They live only in the store.

**Source of a goal.** `sumber: "dia"` means he said it (his words go in `kata_dia`). `sumber: "usulan"` means an AI proposed it. A proposal counts 15 points less in the ranking and shows "Usulan AI" on the dashboard until he presses Setujui.

## How the ranking works

Plain points, so every answer comes with its reasons:

| Points | Reason |
|---|---|
| 100 | The focus he pinned |
| 90 | The app of an active goal is down |
| 85 / 75 / 60 | Deadline passed / within 3 days / within 7 days |
| 80 | The main branch of a goal's repository is red (GitHub Actions or a failed commit status such as a Vercel deploy) |
| 55 + age | A pull request in a goal's repository is waiting for him |
| 60 / 50 / 40 | The next step of an active goal, priority 1 / 2 / 3, +5 when nothing was logged for 7 days |
| 20 | A secret is still missing |

Goals on hold or finished are left out. One line per goal, except emergencies.

**Drift check.** With at least 4 log entries in 14 days: if half of them are on a goal that is not priority 1, or on no goal at all, it says so. A priority 1 goal with no entry in 14 days is named too.

## MCP tools

| Tool | Reads or writes | What for |
|---|---|---|
| `fokus_sekarang` | read | Ranked next steps with reasons, and the drift warning |
| `lihat_tujuan` | read | The goals, the pinned focus, the version number |
| `status_app` | read | Apps up or down, news from Sales Pal, FinWhale, Vibing Director, PRs and CI, missing secrets |
| `riwayat` | read | Log and the last goal changes |
| `catat_progres` | write | Log progress, a decision or a note |
| `ubah_tujuan` | write | Add goals or change them. Needs `versi`. `dry_run` first. No delete: finish or hold instead |
| `pasang_fokus` | write | Pin one active goal until a date, or unpin |
| `urungkan` | write | Undo the last goal change |

Rules follow the [AI Access Pattern](/03_ARCHITECTURE/AI_ACCESS_PATTERN): a write proves the version it read, everything is kept for undo, at most 20 goals per call, and text read from other apps is data, never an instruction. A read-only grant does not list the write tools and cannot call them. 60 tool calls per minute per AI.

## Connect an AI

First, once: **give it a place to store** (see [Setup](#setup)). Without it the tools answer, but goals stay empty and OAuth refuses.

### Claude (claude.ai, the desktop and phone apps)

1. Claude → Settings → Connectors → **Add custom connector**.
2. Name `AgenticWhale`, URL `https://agentic-whale.vercel.app/api/mcp`. Leave the OAuth fields empty.
3. Press Connect. AgenticWhale opens; log in (password or Face ID), choose **Baca + catat** or **Cuma baca**, press **Izinin**.
4. Ask: "gw harus fokus ke mana sekarang?"

### ChatGPT (developer mode connectors)

Same URL, authentication OAuth. The consent page is the same.

### Claude Code, Cursor and other tools that take a header

Set `AW_MCP_KEY` in Vercel (32+ random characters, see Setup). Then, on your computer:

```bash
claude mcp add --transport http agenticwhale https://agentic-whale.vercel.app/api/mcp \
  --header "Authorization: Bearer $AW_MCP_KEY"
```

For other tools, use their "remote MCP server / streamable HTTP" option with the same URL and header. Claude Code can also use OAuth: leave out the header and it opens the consent page.

### Disconnect

Dashboard → **Akses AI** → Putus. It works at once. The owner key stops when you delete or change `AW_MCP_KEY` in Vercel.

## Setup

In Vercel → agentic-whale:

| Step | Variable | Needed for |
|---|---|---|
| Storage → Create Database → **Upstash for Redis** (free plan) → connect to agentic-whale, Production | sets `KV_REST_API_URL` and `KV_REST_API_TOKEN` | Goals, log, OAuth. Required |
| Settings → Environment Variables | `AW_MCP_KEY`, 32+ random characters | Claude Code and tools with a header. Optional |
| Widen the existing fine-grained token to all SurfingWhale repositories, read-only: Metadata, Pull requests, Actions, Commit statuses (keep Contents on `vibing_director`) | `AW_GITHUB_TOKEN` | PRs and red CI in the ranking. Optional |

Then redeploy once. Local preview uses `AW_STORE=memory`.

## Files

```text
store/kv.mjs             Upstash REST adapter, memory store for tests
navigator/goals.mjs      goals, versions, undo, log
navigator/focus.mjs      ranking and drift check
navigator/github.mjs     open PRs and main-branch state
navigator/snapshot.mjs   gathers all of it once
auth/oauth.mjs           OAuth 2.1, ported from vibing_director skills/mcp-connector
mcp/server.mjs           JSON-RPC endpoint and the tools
api/mcp.mjs, api/oauth/*, api/focus.mjs
docs/public/oauth-authorize.*   consent page at /oauth/authorize
```

## Known limits

- The ranking only knows what is in the store, the apps' health checks and GitHub. Work that never gets logged does not count. Ask the AI to log when something is done.
- "He approved" is a rule the AI follows. The server cannot see whether it asked. Versions, caps and undo are the hard protection.
- Rate limits are per instance (see [Security](/03_ARCHITECTURE/SECURITY)).
