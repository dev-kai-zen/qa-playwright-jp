# Loops

`count()`, `nth()`, and `all()` need `await`. The click inside the loop needs `await` too.

## A fixed list of labels

```js
for (const name of ['Reports', 'Settings', 'Profile']) {
  await page.getByRole('button', { name, exact: true }).click()
  await expect(page.getByRole('heading', { name })).toBeVisible()
}
```

## Every row

```js
const rows = page.getByRole('row')
const count = await rows.count()

for (let i = 0; i < count; i++) {
  const row = rows.nth(i)
  await expect(row).toBeVisible()
}
```

Skip a header row by starting at 1:

```js
for (let i = 1; i < count; i++) {
  await rows.nth(i).getByRole('button', { name: 'Open', exact: true }).click()
}
```

## Read each item, then act

```js
const items = page.getByRole('listitem')

for (const item of await items.all()) {
  const label = (await item.innerText()).trim()
  if (label === 'Pending') {
    await item.getByRole('button', { name: 'Open', exact: true }).click()
    break
  }
}
```

`break` leaves the loop. `continue` skips to the next item.

## Stop when there is nothing to test

```js
const rows = page.locator('table tbody tr')

if ((await rows.count()) === 0) {
  await markBlockedCase(caseId, 'Blocked: No entries available to test.')
  return
}

await rows.first().getByRole('button', { name: 'Open', exact: true }).click()
```

## Next page until the button is disabled

```js
const next = page.getByRole('button', { name: 'Next', exact: true })

while (await next.isEnabled()) {
  await next.click()
  await expect(page.getByRole('table')).toBeVisible()
}
```

## Repeat until text shows, with a limit

```js
let seen = false

for (let attempt = 0; attempt < 5; attempt++) {
  if (await page.getByText('Ready').isVisible()) {
    seen = true
    break
  }
  await page.getByRole('button', { name: 'Refresh', exact: true }).click()
}

await expect(page.getByText('Ready')).toBeVisible()
```

Prefer `expect(...).toBeVisible()` when you only need to wait. Use the loop when each pass clicks or types again.
