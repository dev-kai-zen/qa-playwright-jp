import { defineConfig } from '@playwright/test'
import { baseUrl } from './helpers/env.js'

const baseURL = baseUrl()

export default defineConfig({
  testDir: './test-cases',
  testMatch: '**/test.spec.js',
  timeout: 180_000,
  fullyParallel: false,
  retries: 0,
  workers: 1,
  reporter: [['list']],
  expect: {
    timeout: 15_000,
  },
  use: {
    baseURL,
  },
})
