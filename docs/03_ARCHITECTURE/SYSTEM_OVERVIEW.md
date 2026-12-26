# System Overview

**Status:** Proposed  
**Last reviewed:** 2026-11-30

## Conceptual layers

1. **Data and storage** — local storage, NAS, cloud synchronization, databases, backups.
2. **Knowledge layer** — indexed documents, metadata, retrieval, and business context.
3. **Agent runtime** — isolated execution environments for specialized agents.
4. **Orchestration** — task routing, scheduling, workflow state, retries, and monitoring.
5. **Integration layer** — APIs, MCP servers, webhooks, and application connectors.
6. **User and business applications** — interfaces through which people request work, review results, and operate the business.
7. **Security and governance** — identity, permissions, secrets, audit logs, and approvals across layers.

## Important distinctions

- A **NAS** provides network-accessible storage; it does not automatically provide agent orchestration.
- A **container runtime** isolates and runs workloads; it does not itself make an agent intelligent.
- An **orchestrator** coordinates tasks and workflows; it needs defined tools, state, and policies.
- A **language model** provides reasoning and generation; it is not the whole agent system.
- **Synchronization is not backup.** Deletions and corruption can propagate through sync systems.

## Architectural direction

Prefer a small, maintainable starting architecture. Evaluate existing tools before building custom infrastructure. Keep the first useful workflow deployable without requiring every planned layer.

## Open architecture questions

- Which data must remain local, and which can be cloud-hosted?
- Is a NAS required immediately, or can the first workflow use existing storage?
- Which agent runtime best fits the hardware and operational budget?
- How should jobs, state, and logs be stored?
- Which operations require human approval? A first answer is in [AI Access Pattern](/03_ARCHITECTURE/AI_ACCESS_PATTERN).
- How will remote access be secured?
