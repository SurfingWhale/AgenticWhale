# Roadmap

**Status:** Proposed  
**Last reviewed:** 2026-11-30

This roadmap is deliberately staged. Do not advance because a technology is interesting; advance when the previous stage produces evidence.

## Stage 0 — Define the system
- [ ] Maintain the product vision and scope.
- [ ] Map existing products and their workflows.
- [ ] List real business problems worth automating.
- [ ] Record constraints: budget, hardware, connectivity, privacy, and maintenance.

**Exit condition:** a prioritized use case and a documented architecture proposal.

## Stage 1 — Prove one agent workflow
- [ ] Select one narrow, low-risk workflow.
- [ ] Define inputs, expected outputs, tools, and approval points.
- [ ] Run the workflow with a cloud model and existing tools where practical.
- [ ] Measure quality, time saved, and cost.
- [ ] Document failure cases.

**Exit condition:** repeatable value demonstrated without requiring a dedicated server.

**Evidence so far:** [EXP-0001](/07_EXPERIMENTS/EXP-0001-finance-assistant) covers the workflow, its approval points and its failures. Time saved and cost are not measured yet, so this stage stays open.

## Stage 2 — Establish data and knowledge foundations
- [ ] Define file organization and source-of-truth rules.
- [ ] Separate active working data from archive and backup.
- [ ] Test secure remote access and selected cloud synchronization.
- [ ] Define knowledge ingestion, retrieval, and retention.

**Exit condition:** authorized workflows can reliably access the right data.

## Stage 3 — Introduce managed agent runtime
- [ ] Evaluate container runtime options.
- [ ] Define agent isolation and resource limits.
- [ ] Add logs, job state, retries, and monitoring.
- [ ] Add secrets management and access controls.

**Exit condition:** a useful agent can run repeatedly in a controlled environment.

## Stage 4 — Orchestrate multiple workflows
- [ ] Add scheduling and event triggers.
- [ ] Define agent-to-agent handoff rules.
- [ ] Add approval queues and notifications.
- [ ] Connect one business application through a documented interface.

**Exit condition:** a multi-step workflow works end-to-end and remains observable.

## Stage 5 — Expand the ecosystem
- [ ] Evaluate additional agents and applications.
- [ ] Add integrations only when justified by a workflow.
- [ ] Review reliability, security, and operating costs.
- [ ] Document deployment and recovery procedures.

**Exit condition:** the platform supports multiple useful business workflows sustainably.
