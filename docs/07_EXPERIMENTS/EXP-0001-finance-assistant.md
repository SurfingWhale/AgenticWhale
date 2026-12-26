# EXP-0001: An assistant that fixes the books

- **Title:** AI access to a live finance application through MCP
- **Date:** 2026-12-24 to 2026-12-26
- **Hypothesis:** an assistant can find and fix real bookkeeping mistakes safely when the application enforces the rules.
- **Business problem:** checking thousands of records by hand takes too long, so mistakes stay.
- **Environment:** SurfingWhale Finance (web app, Firestore, serverless functions), Claude as the assistant, one user, real data.
- **Steps:**
  1. Built sign-in, read tools, write tools, history and undo into the application.
  2. Tested against an emulator.
  3. Connected the assistant to the real application with the owner's permission.
  4. Compared the records with bank statements, showed a plan, got a yes, corrected.
- **Expected result:** correct changes, a history entry for each, nothing written without approval.
- **Actual result:** approved corrections were written and logged. Reading everything for each question used up the database's free daily quota on the first day.
- **What changed because of it:**
  - A daily read budget for the assistant.
  - Writes that read only the records they touch.
  - A compressed copy, so only changes are read. **Exploring:** tested on an emulator, not yet confirmed in production.
- **Evidence:** the application's change history and automated tests. The data is private and stays out of this library.
- **Cost / time:** no extra infrastructure. Time saved was **not measured**.
- **Limitations and failures:**
  - One user and one application.
  - Undo was tested on an emulator only.
  - The assistant cannot know what a payment was *for* when the statement does not say.
- **Conclusion:** the pattern works for reading and for small approved corrections. Reading cost has to be designed in from the start.
- **Status:** Verified (narrow scope)
- **Next step:** measure time saved and the correction rate, then try a read-only server in a second application.
