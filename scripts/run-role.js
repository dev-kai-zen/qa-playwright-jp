/**
 * Run every scenario whose role_code matches.
 *
 *   npm run test:role -- employee
 *   node scripts/run-role.js employee
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { roleCodeFromName } from './generate-qa-report.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const scenariosFile = path.join(root, 'test-cases', 'test-scenarios.json')
const caseRunner = path.join(root, 'scripts', 'run-test-case-id.js')

function roleCodeFromInvocation() {
  const fromArg = process.argv.slice(2).find((arg) => arg && !arg.startsWith('-'))
  if (fromArg) return fromArg
  const event = process.env.npm_lifecycle_event || ''
  const match = event.match(/^test:(.+)$/)
  if (!match) return ''
  const code = match[1]
  if (code === 'case' || code === 'role') return ''
  return code
}

const roleCode = roleCodeFromInvocation()
if (!roleCode) {
  console.error('Pass a role code. Employee is employee. Legal Manager is legal-manager.')
  console.error('  npm run test:role -- employee')
  console.error('  node scripts/run-role.js employee')
  process.exit(1)
}

const doc = JSON.parse(fs.readFileSync(scenariosFile, 'utf8'))
const needle = roleCode.toLowerCase()
const cases = (doc.scenarios || []).filter(
  (row) => String(row.role_code || '').toLowerCase() === needle || roleCodeFromName(row.role) === needle,
)

if (!cases.length) {
  console.error(`No scenarios with role_code "${roleCode}" in test-cases/test-scenarios.json`)
  process.exit(1)
}

console.log(`Role ${roleCode}: ${cases.length} test case${cases.length === 1 ? '' : 's'}`)

let failed = 0
for (const scenario of cases) {
  const result = spawnSync(process.execPath, [caseRunner, scenario.test_case_id], {
    cwd: root,
    stdio: 'inherit',
    env: process.env,
  })
  if (result.status !== 0) failed += 1
}

const passed = cases.length - failed
console.log(`\n${roleCode}: ${passed} passed, ${failed} failed`)
process.exit(failed === 0 ? 0 : 1)
