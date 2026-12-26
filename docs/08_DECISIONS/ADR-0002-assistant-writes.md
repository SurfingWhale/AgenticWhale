# ADR-0002: Assistants change data through plan, approval and undo

- **Status:** Proposed
- **Date:** 2026-12-26
- **Context:** An assistant that can only read finds mistakes and leaves the work to the owner. One that writes freely can damage records.
- **Decision:** applications may offer write tools when these exist first: server-side checks, version checks, a row limit, a change history, and undo. Many edits and all deletions need the user's yes to a shown plan.
- **Alternatives considered:** read-only forever (safe, little time saved); an approval queue inside the app for each change (stronger, slower, more to build).
- **Consequences:** every application needs history and undo before its first write tool.
- **Risks:** approval happens in the conversation, so the server cannot verify it. For actions that cannot be undone, such as sending messages, use an approval queue instead or do not offer the tool.
- **Review trigger:** a wrong change that undo could not repair, or more than one person using the same data.
