# AI instructions

Open only the file that matches the request.

| Request | File |
|---------|------|
| Write, fix, or explain a Playwright script | [write-playwright-script.md](write-playwright-script.md) |
| Add or generate rows in `test-cases/test-scenarios.json` | [generate-test-scenarios.md](generate-test-scenarios.md) |

If the user wants both, write the scenario row first, then the script.

Do not commit `.env`, `playwright-instance/profile/`, `test-results/`, `reports/`, or anything under `test-cases/` except `test-cases/test-scenarios.example.json`.
