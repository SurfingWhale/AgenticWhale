# Business Ecosystem

**Status:** Proposed  
**Last reviewed:** 2026-11-30

AgenticWhale is intended to provide shared infrastructure and coordination capabilities. Business applications retain their own product responsibilities and source repositories.

| Product | Domain | Potential connection |
|---|---|---|
| CraftWhale | Content and creative operations | Content planning, production status, assets, delivery |
| SalesPal | Sales and client management | Lead research support, pipeline summaries, approved follow-ups |
| SurfingWhale Finance | Financial management | Approved financial summaries and reporting |

## Integration principles

- Each application remains useful without AgenticWhale being online.
- Integrations use documented APIs or other explicit contracts.
- Share only the minimum data required.
- Do not assume direct database access is appropriate.
- Define ownership of every important data field.
- Log and review consequential agent actions.
