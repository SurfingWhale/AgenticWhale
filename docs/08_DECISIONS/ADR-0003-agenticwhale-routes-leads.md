# ADR-0003: AgenticWhale is the door for leads

- **Status:** Proposed
- **Date:** 2026-12-26
- **Context:** Each site captured leads its own way: Visufavor wrote straight into SalesPal's Firestore from the browser, UNTMD Sports kept them in its own Firestore, the portfolio kept access requests in Notion, BeUntamed had only an email link. SalesPal could not see most of them, and the open browser path accepted anything in the right shape.
- **Decision:** sites send leads, signed, to one AgenticWhale endpoint. AgenticWhale checks and routes them to SalesPal, which keeps them. This is the first piece of running code in AgenticWhale: a stateless router, no database.
- **Basis:** the owner, 2026-12-26: "Pintunya dari agenticwhale pasti agentic whale atur itu semua"; skills in Vibing Director; bookkeeping in FinWhale.
- **Alternatives considered:** every site writes to SalesPal directly (no single place to add checks or new destinations); CraftLeadTree as the inbox (it is the ops board, not a CRM).
- **Consequences:** a new destination (FinWhale, CraftLeadTree) is one route, not a change in every site. Each site needs one secret, AgenticWhale one per site.
- **Risks:** AgenticWhale down means leads are not routed; each site keeps its own copy or link so nothing is lost. The rate limit is per instance.
- **Review trigger:** spam getting through, or a second kind of event (paid invoices) needing a route.
