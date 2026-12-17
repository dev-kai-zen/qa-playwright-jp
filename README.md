# QA Playwright kit

Reusable Playwright project. One test case is one file, `test-cases/<CASE-ID>/test.spec.js`. The runner writes the result onto the matching row in `test-cases/test-scenarios.json`.

## Setup

1. Install dependencies.

```text
npm install
```

2. Copy the env file, then set `QA_BASE_URL` in `.env`.

```text
cp .env.example .env
```

3. Copy the blank ledger.

```text
cp test-cases/test-scenarios.example.json test-cases/test-scenarios.json
```

4. Open the browser once and sign in. That browser profile stays on this machine.

```text
npm run setup:profile
```

## Run

```text
npm run test:case -- PROJECT-ROLE-001
npm run test:role -- employee
npm run generate:report
npm run edit:scenarios
npm run modify:report
npm run update:screenshots
npm run update:screenshots -- PROJECT-ROLE-001
npm run clear:test_cases
```

`npm run test:case` runs one id. To run a numbered range, such as `LMS-AA-003` through `LMS-AA-015`, loop it. Each id needs a ledger row and a `test.spec.js`. A failed case does not stop the rest.

```bash
for n in $(seq 3 15); do
  npm run test:case -- "$(printf 'LMS-AA-%03d' "$n")"
done
```

`edit:scenarios` is the page for the ledger. Set the roles under test once, then pick a role on each case. Change any case field, add or remove a case, and choose which PNG files are attached. Save writes `test-cases/test-scenarios.json` and rebuilds the print report. If the ledger file is missing, the page can start it from the blank sample. Ctrl+C stops the page.

`npm run test:role -- employee` runs every case whose role name becomes `employee`. A name with spaces, such as Legal Manager, becomes `legal-manager`.

`modify:report` opens the print layout for title, tester, date, and the result text on each card.

`update:screenshots` attaches every PNG in `test-cases/<CASE-ID>/screenshots/` to that case and rebuilds the report. Add the case id after `--` to update one case.

`clear:test_cases` asks you to type `y` or `n` before it deletes local cases. `test-scenarios.example.json` stays.

## What stays off GitHub

`.env`, the signed-in browser profile, local scenarios and scripts under `test-cases/` (except the blank example), screenshots, the HTML report, and Playwright output. Those can contain accounts and what was on screen.

## Playwright syntax

[playwright-cheat-sheet/README.md](playwright-cheat-sheet/README.md)

## Instructions for an assistant

[ai-instructions/README.md](ai-instructions/README.md)
