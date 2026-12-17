# Actions

## Click

```js
await page.getByRole('button', { name: 'Save', exact: true }).click()
await page.getByRole('button', { name: 'Save' }).dblclick()
await page.getByRole('button', { name: 'Row' }).click({ button: 'right' })
await page.getByRole('link', { name: 'Details' }).click({ modifiers: ['Control'] })
```

## Type

`fill` replaces the whole value.

```js
await page.getByLabel('Summary').fill('Headache since this morning')
await page.getByLabel('Summary').clear()
await page.getByLabel('Search').fill('clinic')
await page.getByLabel('Search').press('Enter')
```

One character at a time, when the field reacts to each key:

```js
await page.getByLabel('Search').pressSequentially('clinic', { delay: 50 })
```

Press keys inside a field:

```js
await page.getByLabel('Notes').press('Control+A')
await page.getByLabel('Notes').press('Backspace')
await page.getByLabel('Notes').press('Tab')
```

## Checkbox and radio

```js
await page.getByRole('checkbox', { name: 'I agree' }).check()
await page.getByRole('checkbox', { name: 'I agree' }).uncheck()
await page.getByRole('checkbox', { name: 'I agree' }).setChecked(true)
await page.getByRole('radio', { name: 'Myself' }).check()
```

## Dropdown

Native `<select>`:

```js
await page.getByLabel('Role').selectOption('Nurse')
await page.getByLabel('Role').selectOption({ label: 'Nurse' })
await page.getByLabel('Role').selectOption({ value: 'nurse' })
await page.getByLabel('Tags').selectOption(['Red', 'Blue'])
```

Custom list (click the box, then click the option):

```js
await page.getByRole('combobox', { name: 'Role' }).click()
await page.getByRole('option', { name: 'Nurse', exact: true }).click()
```

## File

```js
await page.getByLabel('Attachment').setInputFiles('C:/Users/you/sample.pdf')
await page.getByLabel('Photos').setInputFiles(['C:/a.png', 'C:/b.png'])
await page.getByLabel('Attachment').setInputFiles([])
```

The last line clears the chosen file.

## Hover and focus

```js
await page.getByRole('button', { name: 'More' }).hover()
await page.getByLabel('Email').focus()
await page.getByRole('button', { name: 'Save' }).scrollIntoViewIfNeeded()
```

## Drag

```js
await page.getByText('Card A').dragTo(page.getByText('Column B'))
```
