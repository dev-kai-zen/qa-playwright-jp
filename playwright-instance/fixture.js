import { test as base, expect } from '@playwright/test'
import { chromium } from 'playwright'
import { profileDir } from './profile.js'

/**
 * Every test gets a headed Chromium window using the saved profile.
 * Import `test` and `expect` from this file, not from `@playwright/test`.
 */
export const test = base.extend({
  context: async ({}, use) => {
    const channel = process.env.QA_BROWSER_CHANNEL?.trim()
    const headless = process.env.QA_TEST_HEADLESS === 'true'
    const opts = { headless, viewport: null, args: ['--start-maximized'] }
    if (channel) opts.channel = channel
    const context = await chromium.launchPersistentContext(profileDir(), opts)
    await use(context)
    await context.close()
  },
  page: async ({ context }, use) => {
    await use(context.pages()[0] ?? (await context.newPage()))
  },
})

export { expect }