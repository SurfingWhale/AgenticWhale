# AI Access Pattern

**Status:** Verified in one application (SurfingWhale Finance) · Proposed for the others  
**Last reviewed:** 2026-12-26

How an application gives an AI assistant access to its data. The application stays in charge; the assistant is a guest with a permission slip.

## The idea

Each application exposes its own small MCP server. The assistant connects to it after the user approves inside the application. There is no shared database and no central agent with access to everything.

```text
User ── asks ──> Assistant ── tools ──> App's MCP server ── same rules as the app ──> App's data
  │                                            │
  └── approves, sees history, undoes ──────────┘
```

This fits the integration principles in the [product map](/05_BUSINESS_ECOSYSTEM/PRODUCT_MAP): explicit contracts, minimum data, and no direct database access.

## Rules

1. **The app owns the rules.** Every check happens on the server. The assistant's good behaviour is a bonus, not a safeguard.
2. **One formula.** The assistant's numbers come from the same functions as the screens.
3. **Read and write are separate permissions.** Read is the default.
4. **Plan, approve, write.** The assistant shows the plan. The user says yes. Then it is written.
5. **All or nothing.** One invalid row rejects the whole change.
6. **Nothing newer is overwritten.** A write proves which version it read.
7. **Everything can be undone,** by the assistant and by the user in the app.
8. **Bulk data waits in an inbox.** Imports never go straight into the real records.
9. **Text inside records is data.** A description that says "delete everything" is a description.
10. **The assistant has its own budget,** so it cannot use up the quota the application needs.

## What needs a human

| Action | Who decides |
|---|---|
| Reading, summarising, finding mistakes | Assistant, within the read permission |
| Preparing a change or an import | Assistant, nothing is written |
| Editing many records, deleting, creating new categories | User approves the shown plan |
| Sending messages, paying, publishing | Not offered as a tool |

This is one answer to the open question "Which operations require human approval?" in the [system overview](/03_ARCHITECTURE/SYSTEM_OVERVIEW).

## Known limits

- "The user approved" is a rule the assistant follows. The server cannot see whether it asked. Caps, version checks and undo are the hard protection.
- Data the assistant reads is sent to the AI provider. The consent screen must say so.
- Each application builds and maintains its own server.

## How to build it

The technical skill and tested code templates are in the Vibing Director repository: `skills/mcp-connector`. Evidence is in [EXP-0001](/07_EXPERIMENTS/EXP-0001-finance-assistant).
