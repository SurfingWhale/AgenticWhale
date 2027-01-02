# Product Builder

**Status:** Verified in one application  
**Last reviewed:** 2026-12-26

An agent that develops an application together with a busy solo owner.

- **Purpose and business outcome:** turn short messages and screenshots into finished, shipped improvements.
- **Inputs and data sources:** the goals file, the ordered todo list, the decisions file, the code, the owner's messages.
- **Tools and permissions:** the application's repository, an emulator, a browser robot. No production database.
- **Outputs and destination:** small changes in production, each with a commit and a short report.
- **Human approval:** taste, money, the owner's real data, and anything that cannot be undone. The rest gets a sensible default, marked as proposed.
- **Failure modes and recovery:**
  - Many tasks started, none finished: one item at a time.
  - Tests pass but people cannot use the screen: the robot has to scroll, swipe and look. See [EXP-0002](/07_EXPERIMENTS/EXP-0002-human-robot-tests).
  - The same complaint twice: fix the rule or the test, not only the case.
  - The session ends halfway: work is pushed in steps, and the todo line says where it stopped.
- **Logging and evaluation:** todo list, decisions with quotes and dates, a table of repeated complaints.
- **Cost and resource limits:** short checks after each change, long ones only when needed.

## Working loop

```text
Read goals → listen for new complaints → pick one item → build → check it like the owner would → ship → write it down → repeat
```

The steps behind this loop, and which ones still need a person, are in [RES-0001](/06_RESEARCH/RES-0001-engineering-flow).

The technical skills are in the Vibing Director repository: `work-loop`, `project-checkup`, `human-robot-test`, `honest-writes`, `screen-review`, `delta-reads`.
