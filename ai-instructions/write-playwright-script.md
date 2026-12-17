# Write a Playwright script

One test case = one row in `test-cases/test-scenarios.json` = one file `test-cases/<CASE-ID>/test.spec.js`.

Write the test so a person can read it from top to bottom. One comment per step. One Playwright action per line when you can.

`test` and `expect` come from `playwright-instance/fixture.js` (saved browser profile). After the app is open, navigate by clicking. Call `page.goto` once, at the start, unless the case itself is a deep link.

## Where labels come from

- **This folder only** (no application repo in the workspace): use the words in the scenario and the labels on the running page. Do not invent component file names.
- **An application repo is open beside this kit:** read the screen that owns the control before choosing a locator. Put that file name in `proof_notes`. Do not invent buttons or headings that are not in the UI.

## Helpers

Import only these from `helpers/case-outcome.js`:

| Helper | Ledger status | When |
|--------|----------------|------|
| `shots(page, caseId, 'name', shotsFolder)` | (picture only) | Save a PNG under `test-cases/<ID>/screenshots/` |
| `markPassedCase(caseId, 'What you saw.')` | **passed** | Every check succeeded. Last line of the test. |
| `markBlockedCase(caseId, 'Blocked: reason.')` | **blocked** | Nothing to test: wrong role, empty table, missing data. Then `return`. |
| `markIncompleteCase(caseId, 'Incomplete: reason.')` | **incomplete** | The case or the screen is not ready to judge. Then `return`. |

Clicks, typing, selects, and checks stay as Playwright: `getByRole`, `getByLabel`, `click`, `fill`, `expect`.

A missing heading or button is a **fail**. Use `await expect(...).toBeVisible()`. Do not catch it and do not call a mark helper for it. Playwright stops the test, and `scripts/run-test-case-id.js` records **failed** on the scenario row.

Do not add a helper for one click, one field, or one case. Clicks, typing, and checks stay in the spec as Playwright.

Sign in once with `npm run profile` so the saved browser profile is already logged in. A sign-in case writes those clicks in the spec.

## File shape

```js
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { test, expect } from '../../playwright-instance/fixture.js'
import { baseUrl } from '../../helpers/env.js'
import {
  shots,
  markPassedCase,
  markBlockedCase,
  markIncompleteCase,
} from '../../helpers/case-outcome.js'

const caseId = 'PROJECT-ROLE-001'
const shotsFolder = path.join(path.dirname(fileURLToPath(import.meta.url)), 'screenshots')

test('Short title from the scenario', async ({ page }) => {
  // Step 1: Open the app
  await page.goto(baseUrl())

  // Step 2: Click the navigation item
  await page.getByRole('button', { name: 'Reports', exact: true }).click()

  // Step 3: The heading is on screen, or the test fails
  await expect(page.getByRole('heading', { name: 'Reports' })).toBeVisible()

  await shots(page, caseId, 'reports', shotsFolder)
  await markPassedCase(caseId, 'Reports is on screen.')
})
```

## How to write each step

| Do | Do not |
|----|--------|
| `// Step 2: Click Reports` above the click | Hide the journey in functions above `test()` |
| `await` every click, `expect`, `shots`, and mark helper | `if (locator.isVisible())` without `await` |
| `return` after `markBlockedCase` or `markIncompleteCase` | Throw an error to mean blocked or incomplete |
| Read the label from the screen, or from the app source when that repo is open | Invent a button name |

Empty list, when the case needs a row:

```js
const rows = page.getByRole('row')
if ((await rows.count()) === 0) {
  await shots(page, caseId, 'blocked-no-entries', shotsFolder)
  await markBlockedCase(caseId, 'Blocked: No entries available to test.')
  return
}
await rows.first().getByRole('button', { name: 'Open', exact: true }).click()
```

## Run

`npm run test:case -- PROJECT-ROLE-001`

The runner clears that case's previous screenshots, runs the spec, and writes `status`, `actual_result`, `remarks`, and screenshot paths on the matching row in `test-cases/test-scenarios.json`.
