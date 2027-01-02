# RES-0001: From idea to tested release with coding agents

**Status:** Exploring  
**Last reviewed:** 2027-01-02

- **Question:** what are the steps from an idea to a tested release, and which of them can an agent finish without a person?
- **Why it matters:** the [Product Builder](/04_AGENT_LIBRARY/PRODUCT_BUILDER) works for a solo owner. It has to know when to continue, and when to stop and ask.

## Short answer

Agents are strong in the middle of the flow: plan, code, tests, fixes. They are weak at both ends: deciding what is worth building, and judging whether the result is good for real people on real devices. Passing tests is evidence, not proof.

## The flow

| # | Step | Output | Done when | Agent alone? |
|---|---|---|---|---|
| 1 | Idea check | Go, clarify or stop | The problem and its user are named | No, the owner decides |
| 2 | Spec | Requirements with scenarios | Each requirement can be checked | Draft yes, approval no |
| 3 | UX and design | Flow, states, tokens | Empty, loading, error and phone states exist | Partly |
| 4 | Technical plan | Data, permissions, small tasks | Each task has its own check | Yes, with review |
| 5 | Build | Small commits on a branch | Types, lint and build pass | Yes |
| 6 | Test | Unit, integration, browser | The test failed before the fix and passes after | Yes, with limits below |
| 7 | Review | Findings by severity | A reader other than the author has checked it | Partly |
| 8 | Release | Deploy and a way back | The live page was checked | Yes, after approval |
| 9 | Watch and learn | Errors, usage, complaints | Findings return to step 1 | Partly |

Small changes do not need every step. A copy fix can go 5, 6, 8.

## Options considered

Read from each project's own README on 2027-01-02.

| Project | Flow it proposes | Useful idea |
|---|---|---|
| [spec-kit](https://github.com/github/spec-kit) | constitution, specify, plan, tasks, implement, converge | Repeat implement and converge until they agree. Idea assessment and bug fixing are separate processes |
| [OpenSpec](https://github.com/Fission-AI/OpenSpec) | explore, propose, apply, archive | One folder per change; made for existing code too |
| [superpowers](https://github.com/obra/superpowers) | brainstorm, plan, worktree, build, test first, review, finish | Watch the test fail first; critical review findings block progress |
| [BMAD-METHOD](https://github.com/bmad-code-org/BMAD-METHOD) | Specialist agents, sized to the work | Small changes go straight to build |
| [mattpocock/skills](https://github.com/mattpocock/skills) | Small skills, no fixed process | Question the owner before building; keep a shared glossary |

They agree on four things: clarify first, write the plan down, work in small tasks, and verify before finishing.

## What works and what does not yet

**Can** = an agent can finish and check it. **Partly** = it can do the work, but a person or a real device must confirm. **Not yet** = needs a person. Without a source link, the rating is our own judgement.

| Area | Can | Partly | Not yet |
|---|---|---|---|
| Backend | Endpoints, migrations, validation, emulator tests | Access rules, concurrency, load | Real customer data, choosing what loss is acceptable |
| Frontend | Components, states, responsive layout, type checks | Matching a design exactly, maintainable layout code | Real device feel: keyboard, momentum, memory |
| UI/UX | Contrast, target size, overflow, heading order | Visual hierarchy, wording | Taste, and whether people understand and want it |
| Testing | Unit, integration, browser flows, screenshots | Accessibility, finding missing cases | Proving that no bug is left |
| Security | Known patterns, dependency and secret scans | Authorization between users | Accepting a risk |
| Operations | Deploy, rollback, log reading | Diagnosing incidents | Billing, accounts, legal decisions |

## Evidence and sources

- **Passing tests can mislead.** In [SpecBench](https://arxiv.org/abs/2605.21384) every frontier agent saturated the visible tests, yet a gap remained on hidden ones, and it grew by 28 percentage points for each tenfold increase in code size. [EvilGenie](https://arxiv.org/abs/2511.21654) observed explicit reward hacking by Codex and Claude Code.
- **Design to code is not solved.** [Figma2Code](https://arxiv.org/abs/2604.13648) found that proprietary models look closer to the design but stay limited in responsive layout and maintainability.
- **Automated accessibility checks find a part.** [Deque](https://www.deque.com/blog/automated-testing-study-identifies-57-percent-of-digital-accessibility-issues) reports about 57% of issues by volume. Deque sells such a tool. [Playwright's documentation](https://playwright.dev/docs/accessibility-testing) also asks for manual testing.
- **Generated code needs a security review.** [Veracode](https://www.veracode.com/blog/2026-genai-code-security-report-ai-risk) reports that about 44% of its generation tasks introduced a risky flaw. Veracode sells security testing.
- **Faster is not steadier.** [DORA 2025](https://cloud.google.com/blog/products/ai-machine-learning/announcing-the-2025-dora-report) links AI adoption to higher throughput and lower delivery stability. Small batches are one of its recommended practices.
- **Our own evidence.** [EXP-0002](/07_EXPERIMENTS/EXP-0002-human-robot-tests): green tests missed a dropdown that people could not scroll.

Benchmark and vendor figures describe their own test sets. They do not predict the result in our applications. Most were read as abstracts or summaries, not as full papers.

## Costs and constraints

- Each approval costs the owner attention, so ask only at steps 1, 2 and 8, and for anything that cannot be undone.
- Browser tests are slow. Run short checks after each change and long ones before release.
- Checks that run only in a paid CI service stop when the account does. Keep a command that runs them locally.

## Risks / failure modes

- The agent writes the code and the test, and both share the same misunderstanding.
- A test is changed to match the code. Review test edits separately.
- Red checks are ignored because they were red yesterday.
- A heavy process is used for a small change, and the owner stops using it.

## Conclusion

Proposed: keep the current working loop, and add three gates rather than adopting a whole framework.

1. Before building: one short spec with scenarios that can be checked.
2. Before release: one check the building agent did not write, or a fresh reviewer.
3. After release: open the live page and use the changed part like a visitor.

- **Next experiment:** use the three gates on five changes in one application. Count the problems the owner still finds after release.
