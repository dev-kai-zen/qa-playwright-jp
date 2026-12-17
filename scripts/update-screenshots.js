/**
 * Point each scenario's screenshots list at the PNG files in its folder.
 *
 *   npm run update:screenshots
 *   npm run update:screenshots -- PROJECT-ROLE-001
 */
import fs from 'node:fs'
import path from 'node:path'
import { casesRootDir, readScenarios, writeQaReport, writeScenarios } from './generate-qa-report.js'

const caseId = process.argv.slice(2).find((arg) => arg && !arg.startsWith('-')) || ''

function pngsFor(id) {
  const dir = path.join(casesRootDir, id, 'screenshots')
  if (!fs.existsSync(dir)) return []
  return fs
    .readdirSync(dir)
    .filter((name) => name.toLowerCase().endsWith('.png'))
    .map((name) => ({ name, mtime: fs.statSync(path.join(dir, name)).mtimeMs }))
    .sort((a, b) => a.mtime - b.mtime)
    .map(({ name }) => `${id}/screenshots/${name}`)
}

const doc = readScenarios()
if (!Array.isArray(doc.scenarios)) doc.scenarios = []

const rows = caseId
  ? doc.scenarios.filter((row) => row.test_case_id === caseId)
  : doc.scenarios

if (caseId && rows.length === 0) {
  console.error(`No scenario ${caseId} in test-cases/test-scenarios.json`)
  process.exit(1)
}

if (rows.length === 0) {
  console.log('No scenarios to update.')
  process.exit(0)
}

for (const row of rows) {
  row.screenshots = pngsFor(row.test_case_id)
  console.log(`${row.test_case_id}: ${row.screenshots.length} screenshot${row.screenshots.length === 1 ? '' : 's'}`)
}

writeScenarios(doc)
const report = writeQaReport(doc)
console.log(`Report written: ${report}`)
