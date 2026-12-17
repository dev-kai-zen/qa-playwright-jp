import { expect } from '@playwright/test'
import { baseUrl, loadQaEnv } from './env.js'

loadQaEnv()

/**
 * Open the app. This gate does not open a popup. It goes to Google in the
 * same tab: Continue with Google, the account for QA_GOOGLE_EMAIL, then
 * Continue. If the dashboard is already open, return.
 *
 * @param {import('playwright').Page} page
 */
export async function signInWithGoogleV2(page) {
  const home = baseUrl()
  await page.goto(home)

  const dashboard = page.getByRole('heading', { name: 'Legal Management Dashboard' })
  const alreadyIn = await dashboard
    .waitFor({ state: 'visible', timeout: 8_000 })
    .then(() => true)
    .catch(() => false)
  if (alreadyIn) return

  const email = process.env.QA_GOOGLE_EMAIL?.trim()
  if (!email) {
    console.log('Missing QA_GOOGLE_EMAIL')
    throw new Error('Missing QA_GOOGLE_EMAIL')
  }

  await page.getByRole('button', { name: 'Google G Continue with Google' }).click()
  await page.getByRole('link', { name: email }).click()
  await page.getByRole('button', { name: 'Continue', exact: true }).click()
  await page.goto(home)
  await expect(dashboard).toBeVisible()
}
