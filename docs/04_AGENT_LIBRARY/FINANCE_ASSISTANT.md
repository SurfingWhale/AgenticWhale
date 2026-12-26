# Finance Assistant

**Status:** Verified for one user  
**Last reviewed:** 2026-12-26

- **Purpose and business outcome:** find and fix bookkeeping mistakes without the owner clicking through every record.
- **Inputs and data sources:** the application's own records through its MCP server; bank statements the owner hands over.
- **Tools and permissions:** read summaries, accounts, records and problems. Edit, delete, import and undo, only with the write permission.
- **Outputs and destination:** answers in chat, imported rows in the application's inbox, approved corrections in the books.
- **Human approval:** needed before editing many records and before every deletion. Payments and transfers do not exist as tools.
- **Failure modes and recovery:**
  - Record changed in the meantime: the write is refused, read again.
  - Daily read budget used up: it says so and when it comes back.
  - Wrong correction: undo from chat or from the application.
  - Unclear meaning of a row: leave it and ask. Never guess where money came from.
- **Logging and evaluation:** each change stores who, when, why, before and after.
- **Cost and resource limits:** daily read budget, at most 50 records per change.
