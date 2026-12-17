# Locators

Prefer the role and the visible name. `exact: true` matches the whole label.

```js
await page.getByRole('button', { name: 'Save', exact: true }).click()
await page.getByRole('link', { name: 'Home', exact: true }).click()
await page.getByRole('heading', { name: 'Reports' })
await page.getByRole('textbox', { name: 'Email' })
await page.getByRole('checkbox', { name: 'I agree' })
await page.getByRole('radio', { name: 'Myself' })
await page.getByRole('combobox', { name: 'Role' })
await page.getByRole('option', { name: 'Nurse' })
await page.getByRole('tab', { name: 'Open' })
await page.getByRole('row', { name: 'Jane Cruz' })
await page.getByRole('cell', { name: 'Pending' })
await page.getByRole('menuitem', { name: 'Sign out' })
```

Other ways to point at something on screen:

```js
await page.getByLabel('Email').fill('name@example.com')
await page.getByPlaceholder('Search').fill('clinic')
await page.getByText('No records yet', { exact: true })
await page.getByAltText('Company logo')
await page.getByTitle('Close')
await page.getByTestId('request-card')
```

Narrow the search when the same label appears twice:

```js
const card = page.getByRole('region', { name: 'Health concern' })
await card.getByRole('button', { name: 'Start', exact: true }).click()

const row = page.getByRole('row').filter({ hasText: 'OH-1001' })
await row.getByRole('button', { name: 'Open', exact: true }).click()

const cardByHeading = page
  .locator('.request-card')
  .filter({ has: page.getByRole('heading', { name: 'Health concern' }) })
```

Pick one of many:

```js
await page.getByRole('row').first()
await page.getByRole('row').last()
await page.getByRole('row').nth(2)
```

`nth` starts at 0. The third row is `nth(2)`.

Count, or read the words, without failing the test:

```js
const count = await page.getByRole('row').count()
const heading = await page.getByRole('heading').first().innerText()
const email = await page.getByLabel('Email').inputValue()
const href = await page.getByRole('link', { name: 'Home' }).getAttribute('href')
```

`isVisible()` answers right now and does not wait:

```js
const open = await page.getByRole('button', { name: 'Expand sidebar' }).isVisible()
```
