# Playwright cheat sheet

Snippets for a spec in this kit. Every action and every `expect` uses `await`.

```js
import { test, expect } from '../../playwright-instance/fixture.js'
```

`page` is the browser tab. `context` is the browser window (more than one tab).

| Topic | File |
|--------|------|
| Find a button, field, row, or text | [locators.md](locators.md) |
| Click, type, check, choose, upload | [actions.md](actions.md) |
| Pass or fail a check | [assertions.md](assertions.md) |
| Repeat steps, walk a table, next page | [loops.md](loops.md) |
| Open the app, keyboard, popup, frame, dialog, screenshot | [browser.md](browser.md) |

Ledger helpers (`shots`, `markPassedCase`, `markBlockedCase`, `markIncompleteCase`) are in `ai-instructions/write-playwright-script.md`. This folder is Playwright only.
