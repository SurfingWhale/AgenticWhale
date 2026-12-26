# ADR-0001: Framework here, technical skills in Vibing Director

- **Status:** Accepted
- **Date:** 2026-12-26
- **Context:** Lessons from building one application are useful for the others. They were spread over that application's own rules and notes.
- **Decision:** AgenticWhale holds the framework: what, why, evidence, decisions. The Vibing Director repository holds the technical skills: how, with code templates. Each application keeps its own rules.
- **Basis:** the owner, 2026-12-26: "semuanya di kerangkain agentic whale … skills repo teknisnya di vibecoding director".
- **Alternatives considered:** everything in one repository (mixes reading material with installable files); a copy in each application (copies drift apart).
- **Consequences:** a lesson is written once and linked. Applications install skills instead of copying text.
- **Risks:** the two repositories can disagree. When they do, the skill describes how, this library decides why.
- **Review trigger:** a third application uses the skills, or a skill needs application-specific rules.
