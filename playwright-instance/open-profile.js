import { chromium } from 'playwright'
import { baseUrl } from '../helpers/env.js'
import { profileDir } from './profile.js'

const dir = profileDir()
console.log(`Browser profile: ${dir}`)
console.log('Sign in if asked. Close the window when the session should be saved.')
console.log(`Opening: ${baseUrl()}\n`)

const context = await chromium.launchPersistentContext(dir, {
  headless: false,
  viewport: null,
  args: ['--start-maximized'],
})
const page = context.pages()[0] ?? (await context.newPage())
await page.goto(baseUrl(), { waitUntil: 'domcontentloaded' })

await new Promise((resolve) => {
  context.on('close', resolve)
})
