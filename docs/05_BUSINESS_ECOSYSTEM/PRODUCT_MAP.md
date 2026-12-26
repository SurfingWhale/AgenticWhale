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
| SalesPal | **Verified:** own MCP server (live 2026-12-26). **Proposed:** receives every site's leads through AgenticWhale ([Lead Routing](/03_ARCHITECTURE/LEAD_ROUTING)) | Leads from all sites in one place |
| CraftWhale | Not assessed | Project checkup |
| CraftLeadTree | Ops board: receives SalesPal's `invoice.paid` / `quote.accepted`. Not a lead source | Keep as ops; route its events through AgenticWhale later |

The pattern is described in [AI Access Pattern](/03_ARCHITECTURE/AI_ACCESS_PATTERN).

## Integration principles

- Each application remains useful without AgenticWhale being online.
- Integrations use documented APIs or other explicit contracts.
- Share only the minimum data required.
- Do not assume direct database access is appropriate.
- Define ownership of every important data field.
- Log and review consequential agent actions.
