/**
 * Delete local test cases. Keeps test-scenarios.example.json.
 *
 *   npm run clear:test_cases
 */
import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const casesRoot = path.join(root, 'test-cases')
const keep = new Set(['test-scenarios.example.json'])

function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close()
      resolve(String(answer).trim().toLowerCase())
    })
  })
}

if (!fs.existsSync(casesRoot)) {
  console.log('No test-cases folder. Nothing to clear.')
  process.exit(0)
}

const targets = fs.readdirSync(casesRoot).filter((name) => !keep.has(name))

if (targets.length === 0) {
  console.log('Nothing to clear. test-scenarios.example.json is the only file left.')
  process.exit(0)
}

console.log('This will delete everything in test-cases/ except test-scenarios.example.json:')
for (const name of targets) console.log(`  ${name}`)
console.log('')

const answer = await ask('Type y to delete, or n to cancel: ')
if (answer !== 'y') {
  console.log('Cancelled. Nothing was deleted.')
  process.exit(0)
}

for (const name of targets) {
  fs.rmSync(path.join(casesRoot, name), { recursive: true, force: true })
}

console.log(`Cleared ${targets.length} item${targets.length === 1 ? '' : 's'}.`)
