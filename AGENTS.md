# QA Playwright kit

Before writing or editing tests, open `ai-instructions/README.md` and follow only the instruction file that matches the request.

- A Playwright script: `ai-instructions/write-playwright-script.md`
- Ledger rows in `test-scenarios.json`: `ai-instructions/generate-test-scenarios.md`

New scripts use Playwright for clicks, typing, and checks. The helpers they import are `signInWithGoogle`, `shots`, `markPassedCase`, `markBlockedCase`, and `markIncompleteCase`.

Do not commit `.env`, `playwright-instance/profile/`, `test-results/`, `reports/`, or anything under `test-cases/` except `test-cases/test-scenarios.example.json`.
