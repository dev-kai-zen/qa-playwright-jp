import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))

/** Saved Chromium session (cookies, Google sign-in). */
export function profileDir() {
  const fromEnv = process.env.QA_BROWSER_PROFILE_DIR?.trim()
  if (fromEnv) return path.resolve(fromEnv)
  return path.join(here, 'profile')
}
