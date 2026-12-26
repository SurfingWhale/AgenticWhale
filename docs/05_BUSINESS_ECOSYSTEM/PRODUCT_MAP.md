# Business Ecosystem

**Status:** Proposed  
**Last reviewed:** 2026-12-26

AgenticWhale is intended to provide shared infrastructure and coordination capabilities. Business applications retain their own product responsibilities and source repositories.

| Product | Domain | Potential connection |
|---|---|---|
| CraftWhale | Content and creative operations | Content planning, production status, assets, delivery |
| SalesPal | Sales and client management | Lead research support, pipeline summaries, approved follow-ups |
| SurfingWhale Finance | Financial management | Approved financial summaries and reporting |

## Where each product stands

| Product | AI access | Next step (Proposed) |
|---|---|---|
| SurfingWhale Finance | **Verified:** own MCP server with read, approved writes and undo. Not connected to other products. | Measure time saved |
| SalesPal | On hold by its own roadmap until the main application is stable | Reliable saves and human-like tests first, then a read-only server |
| CraftWhale | Not assessed | Project checkup |

The pattern is described in [AI Access Pattern](/03_ARCHITECTURE/AI_ACCESS_PATTERN).

## Integration principles

- Each application remains useful without AgenticWhale being online.
- Integrations use documented APIs or other explicit contracts.
- Share only the minimum data required.
- Do not assume direct database access is appropriate.
- Define ownership of every important data field.
- Log and review consequential agent actions.
