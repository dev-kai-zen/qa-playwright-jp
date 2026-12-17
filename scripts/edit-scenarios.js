/**
 * Edit the whole ledger in the browser, including screenshot attachments.
 *
 *   npm run edit:scenarios
 *
 * Save writes test-cases/test-scenarios.json and rebuilds the print report.
 * Stop the server with Ctrl+C.
 */
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { spawn } from 'node:child_process'
import {
  casesRootDir,
  readScenarios,
  scenariosPath,
  cleanSteps,
  roleCodeFromName,
  STATUS_VALUES,
  writeQaReport,
  writeScenarios,
} from './generate-qa-report.js'

const exampleFile = path.join(casesRootDir, 'test-scenarios.example.json')

function openBrowser(url) {
  if (process.platform === 'win32') {
    spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref()
    return
  }
  const command = process.platform === 'darwin' ? 'open' : 'xdg-open'
  spawn(command, [url], { detached: true, stdio: 'ignore' }).unref()
}

function send(res, status, body, type) {
  res.writeHead(status, { 'Content-Type': type || 'text/plain; charset=utf-8' })
  res.end(body)
}

function sendJson(res, status, value) {
  send(res, status, JSON.stringify(value), 'application/json; charset=utf-8')
}

async function readBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > 8_000_000) throw new Error('Body too large')
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString('utf8')
}

function loadDoc() {
  try {
    const doc = readScenarios()
    if (!Array.isArray(doc.scenarios)) doc.scenarios = []
    return doc
  } catch {
    return null
  }
}

function safeId(value) {
  const id = String(value || '').trim()
  if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,80}$/.test(id)) {
    throw new Error(`Case id must use letters, numbers, dot, underscore, or hyphen: ${id || '(empty)'}`)
  }
  return id
}

function lines(value) {
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean)
  return String(value || '')
    .split(/\r?\n/)
    .map((item) => item.trim())
    .filter(Boolean)
}

function listPngs(id) {
  const dir = path.join(casesRootDir, id, 'screenshots')
  if (!fs.existsSync(dir)) return []
  return fs
    .readdirSync(dir)
    .filter((name) => name.toLowerCase().endsWith('.png'))
    .map((name) => ({ name, mtime: fs.statSync(path.join(dir, name)).mtimeMs }))
    .sort((a, b) => a.mtime - b.mtime)
    .map(({ name }) => `${id}/screenshots/${name}`)
}

function filesFor(doc) {
  const files = {}
  for (const row of doc?.scenarios || []) {
    if (row?.test_case_id) files[row.test_case_id] = listPngs(row.test_case_id)
  }
  return files
}

function cleanBrd(raw) {
  const requirements = Array.isArray(raw.requirements) ? raw.requirements : []
  return {
    document_id: String(raw.document_id || '').trim(),
    document_label: String(raw.document_label || '').trim(),
    document_title: String(raw.document_title || '').trim(),
    document_control_number: String(raw.document_control_number || '').trim(),
    document_version: String(raw.document_version || '').trim(),
    document_date: String(raw.document_date || '').trim(),
    architecture_module: String(raw.architecture_module || '').trim(),
    module_label: String(raw.module_label || '').trim(),
    requirement_ids: lines(raw.requirement_ids),
    requirements: requirements
      .map((row) => ({
        id: String(row.id || '').trim(),
        statement: String(row.statement || '').trim(),
      }))
      .filter((row) => row.id || row.statement),
    source_file: String(raw.source_file || '').trim(),
  }
}

function renameCaseDir(fromId, toId) {
  const from = path.join(casesRootDir, fromId)
  const to = path.join(casesRootDir, toId)
  if (!fs.existsSync(from)) return
  if (fs.existsSync(to)) throw new Error(`Folder already exists for ${toId}`)
  fs.renameSync(from, to)
}

function removeCaseDir(id) {
  const safe = safeId(id)
  const dir = path.resolve(casesRootDir, safe)
  const root = path.resolve(casesRootDir)
  if (dir === root || !dir.startsWith(root + path.sep)) return
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return
  fs.rmSync(dir, { recursive: true, force: true })
}

function cleanShots(id, list) {
  const prefix = `${id}/screenshots/`
  return (Array.isArray(list) ? list : [])
    .map((item) => String(item).split('\\').join('/'))
    .filter((rel) => rel.startsWith(prefix) && rel.toLowerCase().endsWith('.png') && !rel.includes('..'))
}

function applySave(payload) {
  const current = loadDoc() || { title: 'QA Testing', scenarios: [] }
  const seen = new Set()
  const scenarios = []
  for (const raw of payload.scenarios || []) {
    const id = safeId(raw.test_case_id)
    if (seen.has(id)) throw new Error(`Duplicate case id ${id}`)
    seen.add(id)
    const previous = String(raw.previous_id || id).trim()
    if (previous && previous !== id) {
      safeId(previous)
      renameCaseDir(previous, id)
    }
    const status = String(raw.status || 'not_run').toLowerCase()
    const row = {
      test_case_id: id,
      source: raw.source === 'BRD' ? 'BRD' : 'APP',
      role: String(raw.role || '').trim(),
      role_code: roleCodeFromName(raw.role),
      description: String(raw.description || ''),
      steps: cleanSteps(raw.steps),
      expected_result: String(raw.expected_result || ''),
      actual_result: String(raw.actual_result || ''),
      remarks: String(raw.remarks || ''),
      screenshots: cleanShots(id, raw.screenshots),
      status: STATUS_VALUES.has(status) ? status : 'not_run',
      tester_notes: lines(raw.tester_notes),
      proof_notes: String(raw.proof_notes || ''),
    }
    if (row.source === 'BRD') row.brd_reference = cleanBrd(raw.brd_reference || {})
    scenarios.push(row)
    fs.mkdirSync(path.join(casesRootDir, id), { recursive: true })
  }
  const title = String(payload.title || current.title || 'QA Testing').trim() || 'QA Testing'
  current.title = title
  current.report = {
    title: String(payload.report_title || title).trim() || title,
    tester: String(payload.tester || '').trim(),
    date: String(payload.date || '').trim(),
  }
  current.roles = [...new Set((payload.roles || []).map((name) => String(name).trim()).filter(Boolean))]
  const previousIds = (current.scenarios || []).map((row) => row && row.test_case_id).filter(Boolean)
  const kept = new Set(scenarios.map((row) => row.test_case_id))
  current.scenarios = scenarios
  writeScenarios(current)
  writeQaReport(current)
  for (const id of previousIds) {
    if (!kept.has(id)) removeCaseDir(id)
  }
  return current
}

function startFromExample() {
  if (!fs.existsSync(exampleFile)) throw new Error('Missing test-scenarios.example.json')
  if (!fs.existsSync(scenariosPath())) fs.copyFileSync(exampleFile, scenariosPath())
  return loadDoc()
}

function shotFile(urlPath) {
  const rel = decodeURIComponent(urlPath.slice('/shots/'.length))
  if (!rel || rel.includes('..')) return null
  const abs = path.resolve(casesRootDir, rel)
  const root = path.resolve(casesRootDir) + path.sep
  if (!abs.startsWith(root) || !abs.toLowerCase().endsWith('.png') || !fs.existsSync(abs)) return null
  return abs
}

const pageHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Test scenarios</title>
  <script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"></script>
</head>
<body class="min-h-screen bg-slate-100 text-slate-900 antialiased">
  <div id="empty" class="hidden mx-auto max-w-lg px-6 py-24 text-center">
    <div class="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
      <p class="text-sm text-slate-500">There is no ledger yet.</p>
      <button type="button" id="start" class="mt-4 rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-orange-500">Start from blank sample</button>
    </div>
  </div>
  <div id="app" class="hidden min-h-screen grid grid-cols-[340px_minmax(0,1fr)]">
    <aside class="sticky top-0 flex h-screen flex-col bg-slate-900 text-slate-100">
      <div class="flex items-center justify-between border-b border-slate-800 px-4 py-4">
        <div>
          <p class="text-xs font-semibold uppercase tracking-wider text-orange-400">QA ledger</p>
          <h2 class="text-base font-semibold text-white">Cases</h2>
        </div>
        <button type="button" id="add" class="rounded-lg bg-orange-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-orange-500">Add</button>
      </div>
      <div class="space-y-2 px-3 pt-3">
        <input id="find" type="search" placeholder="Search cases" class="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white outline-none placeholder:text-slate-400 focus:border-orange-500" />
        <label class="block text-xs font-semibold uppercase tracking-wide text-slate-400">Status
          <select id="status-filter" class="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm font-normal normal-case tracking-normal text-white outline-none focus:border-orange-500">
            <option value="">All statuses</option>
            <option value="not_run">Not executed</option>
            <option value="passed">Pass</option>
            <option value="failed">Failed</option>
            <option value="blocked">Blocked</option>
            <option value="pending">Pending</option>
            <option value="incomplete">Incomplete</option>
            <option value="skipped">Skipped</option>
          </select>
        </label>
      </div>
      <div id="list" class="flex flex-1 flex-col gap-2 overflow-auto p-3"></div>
    </aside>
    <div class="min-w-0">
      <header class="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-slate-200 bg-white/90 px-6 py-4 backdrop-blur">
        <div>
          <h1 class="text-lg font-semibold text-slate-900">Test scenarios</h1>
          <p class="text-sm text-slate-500">Save writes the ledger and rebuilds the print report.</p>
        </div>
        <div class="flex items-center gap-3">
          <span id="message" class="text-sm text-slate-500"></span>
          <button type="button" id="config-toggle" class="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50">Change configuration</button>
          <button type="button" id="save" class="hidden rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-orange-500">Save</button>
        </div>
      </header>
      <main class="space-y-4 p-6">
        <section class="hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" id="config">
          <h2 class="text-sm font-semibold text-slate-900">Report</h2>
          <p class="mb-4 text-sm text-slate-500">Used once on the printed report.</p>
          <div class="grid gap-4 md:grid-cols-3">
            <label class="block text-xs font-semibold uppercase tracking-wide text-slate-500">Report title<input id="report_title" data-config="report_title" class="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal normal-case tracking-normal text-slate-900 shadow-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-200" /></label>
            <label class="block text-xs font-semibold uppercase tracking-wide text-slate-500">Tester<input id="tester" data-config="tester" class="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal normal-case tracking-normal text-slate-900 shadow-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-200" /></label>
            <label class="block text-xs font-semibold uppercase tracking-wide text-slate-500">Report date<input id="date" data-config="date" class="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal normal-case tracking-normal text-slate-900 shadow-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-200" /></label>
          </div>
          <div class="mt-5 border-t border-slate-100 pt-4">
            <h3 class="text-xs font-semibold uppercase tracking-wide text-slate-500">Roles under test</h3>
            <p class="mb-3 text-sm text-slate-500">Add each role once. Every case picks from this list. Employee runs as <span class="font-mono text-xs">employee</span>.</p>
            <div id="roles" class="flex flex-col gap-2"></div>
            <button type="button" id="add-role" class="mt-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50">Add role</button>
          </div>
        </section>
        <section class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" id="editor"></section>
      </main>
    </div>
  </div>
  <script>
    const STATUSES = ['not_run','passed','failed','blocked','pending','incomplete','skipped']
    let doc = null
    let files = {}
    let selected = 0

    const empty = document.getElementById('empty')
    const app = document.getElementById('app')
    const message = document.getElementById('message')

    function show(text) { message.textContent = text || '' }

    async function load() {
      const res = await fetch('/api/doc')
      const data = await res.json()
      if (!data.doc) {
        empty.classList.remove('hidden')
        app.classList.add('hidden')
        document.getElementById('save').classList.add('hidden')
        return
      }
      doc = data.doc
      files = data.files || {}
      if (!doc.report) doc.report = {}
      if (!Array.isArray(doc.roles)) doc.roles = []
      const knownRoles = new Set(doc.roles)
      for (const row of doc.scenarios) {
        const name = String(row.role || '').trim() || String(row.role_code || '').trim()
        if (name && !knownRoles.has(name)) {
          doc.roles.push(name)
          knownRoles.add(name)
        }
      }
      if (selected >= doc.scenarios.length) selected = 0
      empty.classList.add('hidden')
      app.classList.remove('hidden')
      document.getElementById('save').classList.remove('hidden')
      fillConfig()
      render()
    }

    function fillConfig() {
      document.getElementById('report_title').value = doc.report.title || doc.title || ''
      document.getElementById('tester').value = doc.report.tester || ''
      document.getElementById('date').value = doc.report.date || ''
      renderRoles()
    }

    function readConfig() {
      if (!doc) return
      const title = document.getElementById('report_title').value.trim()
      doc.title = title
      doc.report.title = title
      doc.report.tester = document.getElementById('tester').value.trim()
      doc.report.date = document.getElementById('date').value.trim()
      const seen = new Set()
      doc.roles = [...document.querySelectorAll('[data-role-name]')].map((node) => node.value.trim()).filter((name) => {
        if (!name || seen.has(name)) return false
        seen.add(name)
        return true
      })
    }

    function trashButton() {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'rounded-lg border border-slate-200 p-2 text-rose-600 hover:bg-rose-50'
      button.setAttribute('aria-label', 'Delete')
      button.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" class="size-4" aria-hidden="true"><path fill-rule="evenodd" d="M8.75 1A2.75 2.75 0 006 3.75v.443c-.795.077-1.584.176-2.365.298a.75.75 0 10.23 1.482l.149-.022.841 10.518A2.75 2.75 0 007.596 19h4.807a2.75 2.75 0 002.742-2.53l.841-10.52.149.023a.75.75 0 00.23-1.482A41.03 41.03 0 0014 4.193V3.75A2.75 2.75 0 0011.25 1h-2.5zM10 4c.84 0 1.673.025 2.5.075V3.75c0-.69-.56-1.25-1.25-1.25h-2.5c-.69 0-1.25.56-1.25 1.25v.325C8.327 4.025 9.16 4 10 4zM8.58 7.72a.75.75 0 00-1.5.06l.3 7.5a.75.75 0 101.5-.06l-.3-7.5zm4.34.06a.75.75 0 10-1.5-.06l-.3 7.5a.75.75 0 101.5.06l.3-7.5z" clip-rule="evenodd"></path></svg>'
      return button
    }

    function renderRoles() {
      const box = document.getElementById('roles')
      box.replaceChildren()
      const names = doc.roles.length ? doc.roles : ['']
      for (const name of names) addRoleRow(name)
    }

    function addRoleRow(name) {
      const line = document.createElement('div')
      line.className = 'grid grid-cols-[1fr_auto] items-center gap-2'
      const input = document.createElement('input')
      input.className = controlClass
      input.dataset.roleName = '1'
      input.dataset.previous = name || ''
      input.value = name || ''
      input.placeholder = 'Role name'
      input.addEventListener('change', () => {
        readForm()
        const previous = input.dataset.previous || ''
        const next = input.value.trim()
        if (previous && next && previous !== next) {
          for (const row of doc.scenarios) {
            if (row.role === previous) row.role = next
          }
        }
        input.dataset.previous = next
        render()
      })
      const remove = trashButton()
      remove.addEventListener('click', () => {
        readForm()
        const name = input.value.trim()
        line.remove()
        if (name) {
          for (const row of doc.scenarios) {
            if (row.role === name) row.role = ''
          }
        }
        render()
      })
      line.append(input, remove)
      document.getElementById('roles').appendChild(line)
    }

    const controlClass = 'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-normal normal-case tracking-normal text-slate-900 shadow-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-200'
    const inputClass = 'mt-1.5 ' + controlClass
    const ghostClass = 'rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50'

    function field(label, value, key, multiline, hint) {
      const wrap = document.createElement('label')
      wrap.className = 'mb-3 block text-xs font-semibold uppercase tracking-wide text-slate-500'
      wrap.appendChild(document.createTextNode(label))
      if (hint) {
        const note = document.createElement('span')
        note.className = 'mt-1 block font-normal normal-case tracking-normal text-slate-400'
        note.textContent = hint
        wrap.appendChild(note)
      }
      const input = document.createElement(multiline ? 'textarea' : 'input')
      input.className = inputClass + (multiline ? ' min-h-24' : '')
      input.value = value || ''
      input.dataset.key = key
      wrap.appendChild(input)
      return wrap
    }

    function lineEditor(values, dataAttr, placeholder) {
      const box = document.createElement('div')
      box.className = 'flex flex-col gap-2'
      const seed = values && values.length ? values : ['']
      for (const value of seed) box.appendChild(lineRow(dataAttr, value, placeholder))
      return box
    }

    function lineRow(dataAttr, value, placeholder) {
      const line = document.createElement('div')
      line.className = 'grid grid-cols-[1fr_auto] items-center gap-2'
      const input = document.createElement('input')
      input.className = controlClass
      input.dataset[dataAttr] = '1'
      input.value = value || ''
      input.placeholder = placeholder
      const remove = trashButton()
      remove.addEventListener('click', () => line.remove())
      line.append(input, remove)
      return line
    }

    function addLineButton(label, box, dataAttr, placeholder, className) {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = className || (ghostClass + ' mt-2')
      button.textContent = label
      button.addEventListener('click', () => box.appendChild(lineRow(dataAttr, '', placeholder)))
      return button
    }

    function stepsOf(row) {
      const steps = Array.isArray(row.steps) ? row.steps : []
      const older = Array.isArray(row.prerequisites) ? row.prerequisites : []
      const list = steps.map((step, index) => {
        if (step && typeof step === 'object') {
          return { prerequisite: step.prerequisite || '', text: step.text || '' }
        }
        return { prerequisite: older[index] || '', text: step || '' }
      })
      return list.length ? list : [{ prerequisite: '', text: '' }]
    }

    function stepCard(step) {
      const line = document.createElement('div')
      line.dataset.stepRow = '1'
      line.className = 'rounded-xl border border-slate-200 p-3'
      const preLabel = document.createElement('label')
      preLabel.className = 'mb-3 block text-xs font-semibold uppercase tracking-wide text-slate-500'
      preLabel.appendChild(document.createTextNode('Prerequisite'))
      const pre = document.createElement('input')
      pre.className = controlClass + ' mt-1.5'
      pre.dataset.prereq = '1'
      pre.placeholder = 'A request has already been created'
      pre.value = step.prerequisite || ''
      preLabel.appendChild(pre)
      const stepLine = document.createElement('div')
      stepLine.className = 'grid grid-cols-[1fr_auto] items-end gap-2'
      const stepLabel = document.createElement('label')
      stepLabel.className = 'block text-xs font-semibold uppercase tracking-wide text-slate-500'
      stepLabel.appendChild(document.createTextNode('Step'))
      const input = document.createElement('input')
      input.className = controlClass + ' mt-1.5'
      input.dataset.step = '1'
      input.placeholder = 'Step'
      input.value = step.text || ''
      stepLabel.appendChild(input)
      const remove = trashButton()
      remove.addEventListener('click', () => line.remove())
      stepLine.append(stepLabel, remove)
      line.append(preLabel, stepLine)
      return line
    }

    function stepEditor(row) {
      const box = document.createElement('div')
      box.className = 'flex flex-col gap-3'
      for (const step of stepsOf(row)) box.appendChild(stepCard(step))
      return box
    }

    function sectionLabel(text, hint) {
      const wrap = document.createElement('div')
      wrap.className = 'mb-2 mt-4'
      const title = document.createElement('p')
      title.className = 'text-xs font-semibold uppercase tracking-wide text-slate-500'
      title.textContent = text
      wrap.appendChild(title)
      if (hint) {
        const note = document.createElement('p')
        note.className = 'mt-1 text-sm text-slate-500'
        note.textContent = hint
        wrap.appendChild(note)
      }
      return wrap
    }

    function renderList() {
      const list = document.getElementById('list')
      list.replaceChildren()
      const query = (document.getElementById('find').value || '').trim().toLowerCase()
      const statusFilter = document.getElementById('status-filter').value
      let shown = 0
      doc.scenarios.forEach((row, index) => {
        const stepHay = (row.steps || []).map((step) => {
          if (step && typeof step === 'object') return (step.prerequisite || '') + ' ' + (step.text || '')
          return step || ''
        }).join(' ')
        const hay = [row.test_case_id, row.description, row.role, row.status, stepHay].join(' ').toLowerCase()
        const rowStatus = String(row.status || 'not_run').toLowerCase()
        if (statusFilter && rowStatus !== statusFilter) return
        if (query && !hay.includes(query)) return
        shown += 1
        const wrap = document.createElement('div')
        wrap.className = 'grid grid-cols-[1fr_auto] items-center gap-2'
        const button = document.createElement('button')
        button.type = 'button'
        const on = index === selected
        button.className = 'min-w-0 rounded-lg px-3 py-2.5 text-left ' + (on ? 'bg-orange-500 text-white shadow' : 'bg-slate-800 text-slate-100 hover:bg-slate-700')
        const id = document.createElement('strong')
        id.className = 'block truncate text-sm font-semibold'
        id.textContent = row.test_case_id || '(new case)'
        const desc = document.createElement('span')
        desc.className = 'block truncate text-xs ' + (on ? 'text-orange-100' : 'text-slate-400')
        desc.textContent = row.description || row.status || ''
        button.append(id, desc)
        button.addEventListener('click', () => { readForm(); selected = index; render() })
        const remove = document.createElement('button')
        remove.type = 'button'
        remove.className = 'rounded-lg border border-slate-700 px-2.5 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500 hover:text-white'
        remove.textContent = 'Remove'
        remove.addEventListener('click', () => {
          const name = row.test_case_id || 'this case'
          if (!confirm('Remove ' + name + ' and delete its folder? The script and screenshots in that folder are deleted.')) return
          readForm()
          doc.scenarios.splice(index, 1)
          if (index < selected) selected -= 1
          if (selected >= doc.scenarios.length) selected = Math.max(0, doc.scenarios.length - 1)
          render()
          saveLedger()
        })
        wrap.append(button, remove)
        list.appendChild(wrap)
      })
      if ((query || statusFilter) && !shown) {
        const none = document.createElement('p')
        none.className = 'px-1 text-sm text-slate-400'
        none.textContent = 'No matching cases.'
        list.appendChild(none)
      }
    }

    function readForm() {
      const form = document.getElementById('editor')
      const row = doc.scenarios[selected]
      if (!row || !form.querySelector('[data-key="test_case_id"]')) return
      const value = (key) => form.querySelector('[data-key="' + key + '"]').value
      row.test_case_id = value('test_case_id').trim()
      row.source = value('source')
      row.role = value('role')
      row.status = value('status')
      row.description = value('description')
      row.expected_result = value('expected_result')
      row.actual_result = value('actual_result')
      row.remarks = value('remarks')
      row.steps = [...form.querySelectorAll('[data-step-row]')].map((line) => ({
        prerequisite: line.querySelector('[data-prereq]').value.trim(),
        text: line.querySelector('[data-step]').value.trim(),
      })).filter((step) => step.prerequisite || step.text)
      delete row.prerequisites
      row.tester_notes = [...form.querySelectorAll('[data-note]')].map((node) => node.value.trim()).filter(Boolean)
      row.screenshots = [...form.querySelectorAll('[data-shot]:checked')].map((node) => node.value)
      if (!row.brd_reference) row.brd_reference = {}
      row.brd_reference.document_id = value('brd_document_id')
      row.brd_reference.document_label = value('brd_document_label')
      row.brd_reference.document_title = value('brd_document_title')
      row.brd_reference.requirement_ids = value('brd_requirement_ids').split(/\\r?\\n/).map((line) => line.trim()).filter(Boolean)
    }

    function render() {
      readConfig()
      renderList()
      const editor = document.getElementById('editor')
      const row = doc.scenarios[selected]
      editor.replaceChildren()
      if (!row) {
        editor.className = 'rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500'
        editor.textContent = 'Add a case to begin.'
        return
      }
      if (!row.previous_id) row.previous_id = row.test_case_id
      if (!row.brd_reference) row.brd_reference = {}
      editor.className = 'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm'
      const heading = document.createElement('h2')
      heading.className = 'mb-4 text-lg font-semibold text-slate-900'
      heading.textContent = row.test_case_id || 'New case'
      const caseId = field('Case id', row.test_case_id, 'test_case_id')
      const sourceLabel = document.createElement('label')
      sourceLabel.className = 'block text-xs font-semibold uppercase tracking-wide text-slate-500'
      sourceLabel.textContent = 'Source'
      const source = document.createElement('select')
      source.className = inputClass
      source.dataset.key = 'source'
      for (const name of ['APP', 'BRD']) {
        const option = document.createElement('option')
        option.value = name
        option.textContent = name
        if ((row.source || 'APP') === name) option.selected = true
        source.appendChild(option)
      }
      sourceLabel.appendChild(source)
      const statusLabel = document.createElement('label')
      statusLabel.className = 'block text-xs font-semibold uppercase tracking-wide text-slate-500'
      statusLabel.textContent = 'Status'
      const status = document.createElement('select')
      status.className = inputClass
      status.dataset.key = 'status'
      for (const name of STATUSES) {
        const option = document.createElement('option')
        option.value = name
        option.textContent = name
        if ((row.status || 'not_run') === name) option.selected = true
        status.appendChild(option)
      }
      statusLabel.appendChild(status)
      const roleLabel = document.createElement('label')
      roleLabel.className = 'block text-xs font-semibold uppercase tracking-wide text-slate-500'
      roleLabel.textContent = 'Role'
      const role = document.createElement('select')
      role.className = inputClass
      role.dataset.key = 'role'
      const currentRole = row.role || row.role_code || ''
      const roleNames = [...doc.roles]
      if (currentRole && !roleNames.includes(currentRole)) roleNames.unshift(currentRole)
      const blankRole = document.createElement('option')
      blankRole.value = ''
      blankRole.textContent = 'Select a role'
      role.appendChild(blankRole)
      for (const name of roleNames) {
        if (!name) continue
        const option = document.createElement('option')
        option.value = name
        option.textContent = name
        if (name === currentRole) option.selected = true
        role.appendChild(option)
      }
      roleLabel.appendChild(role)
      const meta = document.createElement('div')
      meta.className = 'mb-4 grid gap-4 sm:grid-cols-3'
      meta.append(roleLabel, sourceLabel, statusLabel)
      const steps = stepEditor(row)
      const notes = lineEditor(row.tester_notes, 'note', 'Suggestion or observation')
      const addStep = document.createElement('button')
      addStep.type = 'button'
      addStep.className = ghostClass + ' mt-2 mb-6'
      addStep.textContent = 'Add step'
      addStep.addEventListener('click', () => steps.appendChild(stepCard({ prerequisite: '', text: '' })))

      const shotsLabel = document.createElement('label')
      shotsLabel.className = 'mb-2 mt-6 block text-xs font-semibold uppercase tracking-wide text-slate-500'
      shotsLabel.textContent = 'Attachments'
      const shotBox = document.createElement('div')
      shotBox.className = 'mt-3 grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-3'
      const known = new Set([...(files[row.previous_id] || []), ...(files[row.test_case_id] || []), ...(row.screenshots || [])])
      const attached = new Set(row.screenshots || [])
      if (known.size === 0) {
        const none = document.createElement('p')
        none.className = 'col-span-full rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800'
        none.textContent = 'No PNG files in this case folder yet. Drop them in test-cases/' + (row.previous_id || row.test_case_id) + '/screenshots/, then Refresh folder.'
        shotBox.appendChild(none)
      }
      for (const rel of known) {
        const figure = document.createElement('figure')
        figure.className = 'overflow-hidden rounded-xl border border-slate-200 bg-slate-50'
        const onDisk = (files[row.previous_id] || []).includes(rel) || (files[row.test_case_id] || []).includes(rel)
        if (onDisk) {
          const img = document.createElement('img')
          img.src = '/shots/' + rel.split('\\\\').join('/')
          img.className = 'h-32 w-full object-cover'
          img.alt = rel
          figure.appendChild(img)
        } else {
          const missing = document.createElement('div')
          missing.className = 'bg-amber-50 px-3 py-6 text-center text-xs text-amber-800'
          missing.textContent = 'File is not in the folder'
          figure.appendChild(missing)
        }
        const caption = document.createElement('figcaption')
        caption.className = 'flex items-center gap-2 px-2 py-2 text-xs text-slate-600'
        const check = document.createElement('input')
        check.type = 'checkbox'
        check.dataset.shot = '1'
        check.value = rel
        check.checked = attached.has(rel)
        check.className = 'size-4 shrink-0 accent-orange-600'
        caption.append(check, document.createTextNode(' ' + rel.split('/').pop()))
        figure.appendChild(caption)
        shotBox.appendChild(figure)
      }
      const brdBlock = (scenario) => {
        const block = document.createElement('details')
        const summary = document.createElement('summary')
        block.className = 'mt-4 rounded-xl border border-slate-200 px-4 py-3'
        summary.className = 'cursor-pointer text-sm font-semibold text-slate-800'
        summary.textContent = 'BRD reference'
        block.append(
          summary,
          field('BRD document id', scenario.brd_reference.document_id, 'brd_document_id'),
          field('BRD label', scenario.brd_reference.document_label, 'brd_document_label'),
          field('BRD title', scenario.brd_reference.document_title, 'brd_document_title'),
          field('Requirement ids, one per line', (scenario.brd_reference.requirement_ids || []).join('\\n'), 'brd_requirement_ids', true),
        )
        return block
      }
      const refresh = document.createElement('button')
      refresh.type = 'button'
      refresh.className = ghostClass + ' mb-2'
      refresh.textContent = 'Refresh folder'
      refresh.addEventListener('click', async () => {
        readForm()
        const id = row.previous_id || row.test_case_id
        const res = await fetch('/api/files?id=' + encodeURIComponent(id))
        const data = await res.json()
        files[id] = data.files || []
        row.screenshots = data.files || []
        render()
      })

      editor.append(
        heading,
        caseId,
        meta,
        field('Description', row.description, 'description', true),
        sectionLabel('Steps'),
        steps,
        addStep,
        field('Expected result', row.expected_result, 'expected_result', true),
        field('Actual result', row.actual_result, 'actual_result', true),
        field('Remarks', row.remarks, 'remarks', true, 'The test run writes this when a case fails or is blocked.'),
        sectionLabel('Suggestions or observations'),
        notes,
        addLineButton('Add tester note', notes, 'note', 'Suggestion or observation', ghostClass + ' mt-2 mb-6'),
        brdBlock(row),
        shotsLabel,
        refresh,
        shotBox,
      )
    }

    function applyCaseFilter() {
      readForm()
      renderList()
    }
    document.getElementById('find').addEventListener('input', applyCaseFilter)
    document.getElementById('status-filter').addEventListener('change', applyCaseFilter)

    document.getElementById('config-toggle').addEventListener('click', () => {
      const config = document.getElementById('config')
      config.classList.toggle('hidden')
      document.getElementById('config-toggle').textContent = config.classList.contains('hidden')
        ? 'Change configuration'
        : 'Hide configuration'
    })

    document.getElementById('add-role').addEventListener('click', () => addRoleRow(''))

    document.getElementById('add').addEventListener('click', () => {
      if (doc) readForm()
      const id = 'NEW-CASE'
      doc.scenarios.push({
        previous_id: id,
        test_case_id: id,
        source: 'APP',
        role: '',
        role_code: '',
        description: '',
        steps: [{ prerequisite: '', text: '' }],
        expected_result: '',
        actual_result: '',
        remarks: '',
        screenshots: [],
        status: 'not_run',
        tester_notes: [],
        proof_notes: '',
        brd_reference: {},
      })
      selected = doc.scenarios.length - 1
      render()
    })

    async function saveLedger() {
      readConfig()
      readForm()
      show('Saving…')
      const res = await fetch('/api/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: doc.title,
          report_title: doc.report.title,
          tester: doc.report.tester,
          date: doc.report.date,
          roles: doc.roles,
          scenarios: doc.scenarios,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        show(data.error || 'Save failed.')
        return
      }
      show('Saved.')
      await load()
    }

    document.getElementById('save').addEventListener('click', () => saveLedger())

    document.getElementById('start').addEventListener('click', async () => {
      const res = await fetch('/api/start', { method: 'POST' })
      if (!res.ok) { show('Could not create the ledger.'); return }
      await load()
    })

    load()
  </script>
</body>
</html>`

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', 'http://127.0.0.1')
  try {
    if (req.method === 'GET' && url.pathname === '/') {
      send(res, 200, pageHtml, 'text/html; charset=utf-8')
      return
    }
    if (req.method === 'GET' && url.pathname === '/api/doc') {
      const doc = loadDoc()
      sendJson(res, 200, { doc, files: filesFor(doc) })
      return
    }
    if (req.method === 'GET' && url.pathname === '/api/files') {
      const id = safeId(url.searchParams.get('id'))
      sendJson(res, 200, { files: listPngs(id) })
      return
    }
    if (req.method === 'GET' && url.pathname.startsWith('/shots/')) {
      const file = shotFile(url.pathname)
      if (!file) {
        send(res, 404, 'Not found')
        return
      }
      res.writeHead(200, { 'Content-Type': 'image/png' })
      fs.createReadStream(file).pipe(res)
      return
    }
    if (req.method === 'POST' && url.pathname === '/api/start') {
      sendJson(res, 200, { doc: startFromExample() })
      return
    }
    if (req.method === 'POST' && url.pathname === '/api/save') {
      const saved = applySave(JSON.parse(await readBody(req)))
      sendJson(res, 200, { ok: true, doc: saved, files: filesFor(saved) })
      return
    }
    send(res, 404, 'Not found')
  } catch (err) {
    sendJson(res, 400, { error: err.message || 'Bad request' })
  }
})

server.listen(0, '127.0.0.1', () => {
  const { port } = server.address()
  const url = `http://127.0.0.1:${port}/`
  console.log(`Edit scenarios at ${url}`)
  console.log('Press Ctrl+C to stop.')
  openBrowser(url)
})
