import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

function applyEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return
  for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq === -1) continue
    const key = trimmed.slice(0, eq).trim()
    let val = trimmed.slice(eq + 1).trim()
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1)
    }
    if (process.env[key] === undefined) process.env[key] = val
  }
}

/** Read this kit's .env for any key not already set in the environment. */
export function loadQaEnv() {
  applyEnvFile(path.join(root, '.env'))
}

loadQaEnv()

/** App URL for the one `page.goto` at the start of a test. Set QA_BASE_URL in .env. */
export function baseUrl() {
  const raw = process.env.QA_BASE_URL?.trim()
  if (!raw) {
    throw new Error('Set QA_BASE_URL in .env. Copy .env.example to .env and fill it in.')
  }
  return raw.replace(/\/$/, '')
}
