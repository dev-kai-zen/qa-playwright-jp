import { baseUrl, loadQaEnv } from './env.js'

loadQaEnv()

/**
 * Open the app. If the sign-in gate is up, click Google, then the account
 * named by QA_GOOGLE_EMAIL. If the gate is not on screen, return so the
 * next line of the test can run. This does not look for a sidebar.
 *
 * @param {import('playwright').Page} page
 * @param {import('playwright').BrowserContext} context
 */
export async function signInWithGoogle(page, context) {
  await page.goto(baseUrl())

  const bootstrap = page.locator('.opsh-auth-bootstrap')
  if (await bootstrap.isVisible().catch(() => false)) {
    await bootstrap.waitFor({ state: 'detached', timeout: 30_000 })
  }

  const gate = page.locator('.opsh-gate')
  const gateUp = await gate
    .waitFor({ state: 'visible', timeout: 8_000 })
    .then(() => true)
    .catch(() => false)
  if (!gateUp) return

  const email = process.env.QA_GOOGLE_EMAIL?.trim()
  if (!email) {
    console.log('Missing QA_GOOGLE_EMAIL')
    throw new Error('Missing QA_GOOGLE_EMAIL')
  }

  const googleButton = page
    .locator('.opsh-gate__google-slot iframe')
    .contentFrame()
    .getByRole('button')
  await googleButton.waitFor({ state: 'visible', timeout: 30_000 })

  const popupPromise = context.waitForEvent('page', { timeout: 90_000 })
  await googleButton.click()
  const popup = await popupPromise
  await popup.getByText(email, { exact: false }).first().click({ timeout: 90_000 })
  await popup.waitForEvent('close', { timeout: 120_000 }).catch(() => {})

  await gate.waitFor({ state: 'hidden', timeout: 30_000 })
}
