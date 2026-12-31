# Finance Assistant

**Status:** Verified for one user  
**Last reviewed:** 2026-12-31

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

## Job: make the books match the bank

**Status:** Proposed. The two tools below are tested against an emulator; the full loop has not been run on real books yet.

Goal: every account, every month, the recorded balance equals the balance printed by the bank.

1. **Read the balance from the document.** Take only figures printed on the statement or shown in the bank app, with their date. A document without a balance (a plain transaction list) cannot be used for this step: ask for one that has it.
2. **Store it** with `isi_saldo_asli`. Run it with `coba: true` first. This saves a reference point, not a journal entry, so the books do not change.
3. **Compare** with `lihat_kecocokan`: first without an account to see which accounts are off, then per account.
4. **Start at `mulai_beda`**, the first month that differs. Later months often only carry the same difference forward.
5. **Find the cause** with the suspects in the result and `cari_transaksi`. Usual causes: a row recorded twice, a row missing, a transfer in the wrong direction, the wrong source account.
6. **Show the plan and wait for approval**, then fix with `koreksi` or load missing rows with `muat_statement`.
7. **Compare again.** The month must read `cocok` before moving to the next one.

Never close a gap with an adjustment entry. The report marks such a month `tambal`, because the cause is still unknown.

If the tools are missing from the client, reconnect the connector: clients keep the tool list from the time they connected.
