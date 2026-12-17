# Assertions

`expect` waits until the check passes or the timeout is reached (15 seconds in this kit). A failed `expect` stops the test.

## On screen or not

```js
await expect(page.getByRole('heading', { name: 'Reports' })).toBeVisible()
await expect(page.getByText('Saved')).toBeHidden()
await expect(page.getByRole('row')).toHaveCount(3)
await expect(page.getByRole('row')).toHaveCount(0)
```

The opposite check:

```js
await expect(page.getByRole('button', { name: 'Delete' })).not.toBeVisible()
```

## Words and values

```js
await expect(page.getByRole('heading', { name: 'Reports' })).toHaveText('Reports')
await expect(page.getByRole('status')).toContainText('Saved')
await expect(page.getByLabel('Email')).toHaveValue('name@example.com')
await expect(page.getByLabel('Email')).toBeEmpty()
await expect(page.getByLabel('Email')).toBeEditable()
```

## Controls

```js
await expect(page.getByRole('button', { name: 'Save' })).toBeEnabled()
await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled()
await expect(page.getByRole('checkbox', { name: 'I agree' })).toBeChecked()
await expect(page.getByRole('checkbox', { name: 'I agree' })).not.toBeChecked()
await expect(page.getByLabel('Email')).toBeFocused()
```

## Page, link, and class

```js
await expect(page).toHaveURL(/reports/)
await expect(page).toHaveTitle('Reports')
await expect(page.getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/home')
await expect(page.getByRole('button', { name: 'Save' })).toHaveClass(/primary/)
```

## Longer wait for one check

```js
await expect(page.getByRole('heading', { name: 'Reports' })).toBeVisible({ timeout: 30_000 })
```
