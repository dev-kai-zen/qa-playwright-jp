# Browser

## Open and sign in

The first line of a test. Opens the app. If the Google gate is showing, clicks it, then clicks `QA_GOOGLE_EMAIL` in the popup. If that variable is missing, the log line is `Missing QA_GOOGLE_EMAIL` and the test stops. If the session is already signed in, the helper returns and the next line runs.

```js
import { signInWithGoogle } from '../../helpers/google-sign-in.js'

await signInWithGoogle(page, context)
```

## Open, reload, back

After `signInWithGoogle`, move by clicking. Use `goto` only when the case itself is a deep link.

```js
await page.goto(baseUrl())
await page.reload()
await page.goBack()
await page.goForward()
```

Wait until the address changes:

```js
await page.waitForURL(/requests/)
```

## Keyboard for the whole page

```js
await page.keyboard.press('Escape')
await page.keyboard.press('Enter')
await page.keyboard.press('Tab')
await page.keyboard.press('Shift+Tab')
await page.keyboard.press('ArrowDown')
await page.keyboard.press('Control+A')
```

Type into whatever is focused:

```js
await page.keyboard.type('clinic')
```

## New tab or popup

Start waiting before the click.

```js
const popupPromise = context.waitForEvent('page')
await page.getByRole('button', { name: 'Sign in with Google' }).click()
const popup = await popupPromise
await popup.getByText('name@example.com').click()
await popup.waitForEvent('close')
```

## Frame

```js
const frame = page.frameLocator('iframe').first()
await frame.getByRole('button', { name: 'Continue' }).click()
```

A frame with a title:

```js
const payment = page.frameLocator('iframe[title="Payment"]')
await payment.getByLabel('Card number').fill('4242424242424242')
```

## Dialog (alert, confirm, prompt)

Arm the dialog before the click that opens it.

```js
page.once('dialog', async (dialog) => {
  await dialog.accept()
})
await page.getByRole('button', { name: 'Delete', exact: true }).click()
```

Cancel, or type into a prompt:

```js
page.once('dialog', async (dialog) => {
  await dialog.dismiss()
})

page.once('dialog', async (dialog) => {
  await dialog.accept('reason')
})
```

## Screenshot

Playwright:

```js
await page.screenshot({ path: shotsFolder + '/reports.png', fullPage: true })
await page.getByRole('table').screenshot({ path: shotsFolder + '/table.png' })
```

In this kit, use the helper so the runner can attach the picture:

```js
await shots(page, caseId, 'reports', shotsFolder)
```
