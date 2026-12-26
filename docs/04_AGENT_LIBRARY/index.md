# Agent Library

**Status:** Exploring

This directory describes potential specialized agents. A role description does not mean the agent has been implemented.

## Candidate agents

| Agent | Potential responsibility | Initial boundary |
|---|---|---|
| Data Analyst | Analyze approved datasets and produce insights | No access to confidential datasets without explicit authorization |
| Photography | Organize shoots, metadata, selections, and delivery workflow | Does not publish or delete originals without approval |
| Content | Research, plan, draft, and track content production | Human approval before publication |
| Sales | Research leads and support CRM follow-up | No unsolicited outreach or sending messages without approval |
| Finance | Categorize and summarize financial information | No payments or financial-account actions without approval |
| Automation | Run approved recurring workflows | Restricted to explicitly authorized tools |

## Specified agents

| Agent | Status |
|---|---|
| [Finance Assistant](/04_AGENT_LIBRARY/FINANCE_ASSISTANT) | Verified for one user |
| [Product Builder](/04_AGENT_LIBRARY/PRODUCT_BUILDER) | Verified in one application |

## Agent specification template

For each agent, document:
- Purpose and business outcome
- Inputs and data sources
- Tools and permissions
- Outputs and destination
- Human approval requirements
- Failure modes and recovery
- Logging and evaluation
- Cost and resource limits
- Status: Exploring / Proposed / Verified / Deprecated
