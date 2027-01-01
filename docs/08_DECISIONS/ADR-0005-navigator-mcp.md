# ADR-0005: AgenticWhale is the navigator, reachable by any AI over MCP

- **Status:** Proposed (branch `claude/nahkoda`)
- **Date:** 2027-01-01
- **Context:** the owner wants AgenticWhale to steer where he focuses across all projects, by asking any AI. Sales Pal, FinWhale and Excelsio each have their own MCP server already.
- **Decision:** AgenticWhale keeps his goals, one pinned focus and a progress log, ranks the next steps with plain points and reasons, and exposes this as an MCP server at `/api/mcp` (OAuth for Claude and ChatGPT, an owner key for header-based tools). Goals live in Upstash Redis (free), not in the repository, because the repository is public. The dashboard shows the same ranking in "Fokus hari ini".
- **Basis:** the owner, 2027-01-01: "tinggal bilang ai abis itu dia yang drift gw fokus kemana".
- **Alternatives considered:** a goals file in this repository or a data branch (public while the repository is public, and every write could trigger a deployment); Vercel Blob (public URLs); Firestore (another project to set up and secure).
- **Consequences:** one more free service to keep (Upstash). Without it the tools still answer but goals are empty and OAuth is refused.
- **Risks:** an AI could change goals without asking. Versions, the 20-per-call cap, the history and undo limit the damage.
- **Review trigger:** a second person needs their own goals, or the ranking keeps pointing at the wrong thing.
