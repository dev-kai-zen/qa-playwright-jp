/**
 * Run one scenario. Clear that case's previous ledger row and screenshots,
 * write the new result into test-cases/test-scenarios.json, then rebuild the QA report.
 *
 *   npm run test:case -- PROJECT-ROLE-001
 *   node scripts/run-test-case-id.js PROJECT-ROLE-001
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const scenariosFile = path.join(root, 'test-cases', 'test-scenarios.json')
const cli = path.join(root, 'node_modules', '@playwright', 'test', 'cli.js')

function caseIdFromInvocation() {
  const fromArg = process.argv.slice(2).find((arg) => arg && !arg.startsWith('-'))
  if (fromArg) return fromArg
  const event = process.env.npm_lifecycle_event || ''
  const match = event.match(/^test:(?!case$)(.+)$/i)
  return match ? match[1] : ''
}

const caseId = caseIdFromInvocation()
if (!caseId) {
  console.error('Pass one test case id.')
  console.error('  npm run test:case -- PROJECT-ROLE-001')
  console.error('  node scripts/run-test-case-id.js PROJECT-ROLE-001')
  process.exit(1)
}

const doc = JSON.parse(fs.readFileSync(scenariosFile, 'utf8'))
const scenario = doc.scenarios.find((row) => row.test_case_id === caseId)
if (!scenario) {
  console.error(`No scenario ${caseId} in test-cases/test-scenarios.json`)
  process.exit(1)
}

const spec = path.join(root, 'test-cases', caseId, 'test.spec.js')
const resultJson = path.join(root, 'test-results', `${caseId}-result.json`)
let passed = false

/** Keep the thrown message and the code line. Drop the stack frames under it. */
function cleanErrorMessage(raw) {
  if (!raw) return ''
  const text = String(raw).replace(/\u001b\[[0-9;]*m/g, '')
  const kept = []
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*at /.test(line)) break
    kept.push(line)
  }
  return kept.join('\n').trim()
}

function pushError(messages, err) {
  const raw = typeof err === 'string' ? err : err?.message
  const text = cleanErrorMessage(raw)
  if (text && !messages.includes(text)) messages.push(text)
}

function visitSuite(suite, messages) {
  for (const err of suite.errors || []) pushError(messages, err)
  for (const specRow of suite.specs || []) {
    for (const test of specRow.tests || []) {
      for (const result of test.results || []) {
        for (const err of result.errors || []) pushError(messages, err)
      }
    }
  }
  for (const child of suite.suites || []) visitSuite(child, messages)
}

function errorMessageFromReport(filePath) {
  if (!fs.existsSync(filePath)) return ''
  let report
  try {
    report = JSON.parse(fs.readFileSync(filePath, 'utf8'))
  } catch {
    return ''
  }
  const messages = []
  for (const err of report.errors || []) pushError(messages, err)
  for (const suite of report.suites || []) visitSuite(suite, messages)
  return messages.join('\n\n')
}

/**
 * QA report "Actual" is for testers and stakeholders — not raw Playwright output.
 * Technical detail stays in remarks for developers.
 */
function actualResultFromFailure(technicalRemarks) {
  const text = String(technicalRemarks || '').trim()
  if (!text) return 'This test did not meet the expected result.'

  if (!/expect\(locator\)/.test(text)) {
    const first = text.replace(/^Error:\s*/, '').split('\n')[0].trim()
    if (first) return first
  }

  const getByText =
    text.match(/getByText\('([^']+)'\)/) || text.match(/getByText\("([^"]+)"\)/)
  if (getByText && /toBeVisible/.test(text)) {
    const snippet = getByText[1]
    if (snippet.length > 72) {
      return 'Required wording from the acceptance criteria did not appear on the screen in time.'
    }
    return `Required wording did not appear on the screen: “${snippet}”.`
  }

  const headingMatch = text.match(
    /getByRole\('heading',\s*\{\s*name:\s*(?:\/([^/]+)\/|'([^']+)'|"([^"]+)")/,
  )
  const heading = headingMatch?.[1] || headingMatch?.[2] || headingMatch?.[3]
  if (heading && /toBeVisible/.test(text)) {
    return `Required heading did not appear on the screen: “${heading}”.`
  }

  if (/toBeVisible/.test(text)) {
    return 'Something required on this screen did not appear in time.'
  }
  if (/toBeDisabled/.test(text)) {
    return 'A control was enabled when the acceptance criteria say it should stay locked.'
  }
  if (/toBeEnabled/.test(text)) {
    return 'A control stayed disabled when the acceptance criteria say it should be available.'
  }
  if (/toHaveCount\(0\)/.test(text)) {
    return 'Something that should be hidden for this role was still visible on the screen.'
  }

  return 'This test did not meet the expected result. See Remarks for technical detail.'
}

function clearCaseScreenshots(dir) {
  if (!fs.existsSync(dir)) return 0
  let removed = 0
  for (const name of fs.readdirSync(dir)) {
    if (!name.toLowerCase().endsWith('.png')) continue
    fs.unlinkSync(path.join(dir, name))
    removed += 1
  }
  return removed
}

function writeLedger() {
  doc.updated_at = new Date().toISOString()
  fs.writeFileSync(scenariosFile, `${JSON.stringify(doc, null, 2)}\n`, 'utf8')
}

const shotsDir = path.join(root, 'test-cases', caseId, 'screenshots')
const actualResultFile = path.join(root, 'test-cases', caseId, 'actual-result.txt')
const ledgerOutcomeFile = path.join(root, 'test-cases', caseId, 'ledger-outcome.json')
const removedShots = clearCaseScreenshots(shotsDir)
fs.rmSync(resultJson, { force: true })
fs.rmSync(actualResultFile, { force: true })
fs.rmSync(ledgerOutcomeFile, { force: true })
scenario.status = 'pending'
scenario.actual_result = ''
scenario.remarks = ''
scenario.screenshots = []
writeLedger()
console.log(`Cleared ${caseId} (${removedShots} screenshot${removedShots === 1 ? '' : 's'})`)

if (!fs.existsSync(spec)) {
  console.error(`Missing ${spec}`)
  scenario.remarks = 'Missing test.spec.js'
} else {
  const specArg = path.relative(root, spec).split(path.sep).join('/')
  console.log(`\n▶ ${caseId}: ${scenario.description}`)
  const result = spawnSync(process.execPath, [cli, 'test', specArg, '--config=playwright.config.js', '--reporter=list,json'], {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, PLAYWRIGHT_JSON_OUTPUT_FILE: resultJson },
  })
  passed = result.status === 0
  scenario.remarks = passed ? '' : errorMessageFromReport(resultJson) || result.error?.message || 'Playwright test failed.'
}

scenario.screenshots = fs.existsSync(shotsDir)
  ? fs
      .readdirSync(shotsDir)
      .filter((name) => name.endsWith('.png'))
      .map((name) => ({ name, mtime: fs.statSync(path.join(shotsDir, name)).mtimeMs }))
      .sort((a, b) => a.mtime - b.mtime)
      .map(({ name }) => `${caseId}/screenshots/${name}`)
  : []
let ledgerStatus = passed ? 'passed' : 'failed'
if (fs.existsSync(ledgerOutcomeFile)) {
  try {
    const outcome = JSON.parse(fs.readFileSync(ledgerOutcomeFile, 'utf8'))
    if (outcome.status) ledgerStatus = outcome.status
    if (outcome.actual_result != null) scenario.actual_result = String(outcome.actual_result).trim()
    if (outcome.remarks != null) scenario.remarks = String(outcome.remarks).trim()
  } catch {
    scenario.remarks = 'Invalid ledger-outcome.json'
    ledgerStatus = 'failed'
  }
} else if (fs.existsSync(actualResultFile)) {
  scenario.actual_result = fs.readFileSync(actualResultFile, 'utf8').trim()
} else if (passed) {
  scenario.actual_result = 'Expected result met; screenshot saved.'
} else {
  scenario.actual_result = actualResultFromFailure(scenario.remarks)
}

scenario.status = ledgerStatus
const runOk = ledgerStatus === 'passed' || ledgerStatus === 'blocked' || ledgerStatus === 'incomplete'

writeLedger()
console.log(`Updated ${caseId} → ${scenario.status}`)

const report = spawnSync(process.execPath, [path.join(root, 'scripts', 'generate-qa-report.js')], {
  cwd: root,
  stdio: 'inherit',
})

process.exit(runOk && report.status === 0 ? 0 : 1)
