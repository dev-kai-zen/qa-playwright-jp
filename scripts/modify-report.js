/**
 * Open the report in the browser so details can be edited and saved.
 *
 *   npm run modify:report
 *
 * Save writes test-cases/test-scenarios.json, then refreshes the page.
 * Stop the server with Ctrl+C.
 */
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import {
  casesRootDir,
  readScenarios,
  renderReport,
  STATUS_VALUES,
  cleanSteps,
  roleCodeFromName,
  writeQaReport,
  writeScenarios,
} from './generate-qa-report.js'

const doc = readScenarios()
if (!Array.isArray(doc.scenarios)) doc.scenarios = []

function openBrowser(url) {
  if (process.platform === 'win32') {
    spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref()
    return
  }
  const command = process.platform === 'darwin' ? 'open' : 'xdg-open'
  spawn(command, [url], { detached: true, stdio: 'ignore' }).unref()
}

function send(res, status, body, type = 'text/plain; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type })
  res.end(body)
}

async function readBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > 2_000_000) throw new Error('Body too large')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString('utf8')
}

function applySave(payload) {
  const byId = new Map(doc.scenarios.map((row) => [row.test_case_id, row]))
  for (const patch of payload.scenarios || []) {
    const row = byId.get(patch.test_case_id)
    if (!row) continue
    row.description = String(patch.description || '')
    row.role = String(patch.role || '').trim()
    row.role_code = roleCodeFromName(row.role)
    const status = String(patch.status || '').toLowerCase()
    if (STATUS_VALUES.has(status)) row.status = status
    if (Array.isArray(patch.steps)) row.steps = cleanSteps(patch.steps, row.steps)
    row.expected_result = String(patch.expected_result || '')
    row.actual_result = String(patch.actual_result || '')
    row.remarks = String(patch.remarks || '')
    row.tester_notes = Array.isArray(patch.tester_notes)
      ? patch.tester_notes.map((note) => String(note))
      : row.tester_notes
  }
  const title = String(payload.title || doc.title || 'QA Testing Report').trim()
  doc.title = title
  doc.report = {
    title,
    tester: String(payload.tester || '').trim(),
    date: String(payload.date || '').trim(),
  }
  writeScenarios(doc)
  writeQaReport(doc)
}

function screenshotFile(urlPath) {
  const rel = decodeURIComponent(urlPath.slice('/shots/'.length))
  if (!rel || rel.includes('..')) return null
  const abs = path.resolve(casesRootDir, rel)
  const root = path.resolve(casesRootDir) + path.sep
  if (!abs.startsWith(root)) return null
  if (!abs.toLowerCase().endsWith('.png')) return null
  if (!fs.existsSync(abs)) return null
  return abs
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', 'http://127.0.0.1')
  try {
    if (req.method === 'GET' && url.pathname === '/') {
      send(res, 200, renderReport(doc, { editable: true, shotPrefix: '/shots/' }), 'text/html; charset=utf-8')
      return
    }
    if (req.method === 'GET' && url.pathname.startsWith('/shots/')) {
      const file = screenshotFile(url.pathname)
      if (!file) {
        send(res, 404, 'Not found')
        return
      }
      res.writeHead(200, { 'Content-Type': 'image/png' })
      fs.createReadStream(file).pipe(res)
      return
    }
    if (req.method === 'POST' && url.pathname === '/api/save') {
      const payload = JSON.parse(await readBody(req))
      applySave(payload)
      send(res, 200, JSON.stringify({ ok: true }), 'application/json; charset=utf-8')
      return
    }
    send(res, 404, 'Not found')
  } catch (err) {
    send(res, 400, err.message || 'Bad request')
  }
})

server.listen(0, '127.0.0.1', () => {
  const { port } = server.address()
  const url = `http://127.0.0.1:${port}/`
  console.log(`Edit the report at ${url}`)
  console.log('Press Ctrl+C to stop.')
  openBrowser(url)
})
