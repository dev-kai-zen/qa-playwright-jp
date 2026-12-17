/**
 * Build reports/qa-test-report.html from test-cases/test-scenarios.json
 *
 *   npm run generate:report
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { loadQaEnv } from '../helpers/env.js'

loadQaEnv()

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const scenariosFile = path.join(root, 'test-cases', 'test-scenarios.json')
const reportsDir = path.join(root, 'reports')
const casesRoot = path.join(root, 'test-cases')

export function roleCodeFromName(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function asSteps(raw, legacyPrereqs) {
  const steps = Array.isArray(raw) ? raw : []
  const extras = Array.isArray(legacyPrereqs) ? legacyPrereqs : []
  return steps.map((step, index) => {
    if (step && typeof step === 'object') {
      return {
        prerequisite: String(step.prerequisite || '').trim(),
        text: String(step.text || '').trim(),
      }
    }
    return {
      prerequisite: String(extras[index] || '').trim(),
      text: String(step || '').trim(),
    }
  })
}

/** Steps with a prerequisite or instruction. Accepts plain strings from older ledgers. */
export function stepLines(raw, legacyPrereqs) {
  return asSteps(raw, legacyPrereqs).filter((step) => step.prerequisite || step.text)
}

/**
 * Save steps as { prerequisite, text }.
 * A plain string keeps the prerequisite already stored at that index.
 */
export function cleanSteps(raw, previous) {
  const prior = asSteps(previous)
  const incoming = Array.isArray(raw) ? raw : []
  return incoming
    .map((step, index) => {
      if (step && typeof step === 'object') {
        return {
          prerequisite: String(step.prerequisite || '').trim(),
          text: String(step.text || '').trim(),
        }
      }
      return {
        prerequisite: prior[index] ? prior[index].prerequisite : '',
        text: String(step || '').trim(),
      }
    })
    .filter((step) => step.prerequisite || step.text)
}

function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function roleForScenario(s) {
  return s.role || 'QA'
}

/** BRD = required in the Ops Health BRD. APP = a screen the app has that the BRD does not name. */
function sourceTag(s) {
  const raw = String(s.source || '').trim().toUpperCase()
  if (raw === 'BRD' || raw === 'APP') return raw
  return '—'
}

function caseIdLabel(s) {
  return `${s.test_case_id} - ${sourceTag(s)}`
}

function summarizeByRole(scenarios) {
  const map = new Map()
  for (const s of scenarios) {
    const role = roleForScenario(s)
    if (!map.has(role)) {
      map.set(role, {
        role,
        total: 0,
        executed: 0,
        notExecuted: 0,
        pending: 0,
        incomplete: 0,
        pass: 0,
        failed: 0,
        blocked: 0,
      })
    }
    const row = map.get(role)
    row.total += 1
    const st = String(s.status || 'not_run').toLowerCase()
    if (st === 'not_run' || st === 'skipped') row.notExecuted += 1
    else if (st === 'pending') row.pending += 1
    else if (st === 'incomplete') row.incomplete += 1
    else {
      row.executed += 1
      if (st === 'passed') row.pass += 1
      else if (st === 'failed') row.failed += 1
      else if (st === 'blocked') row.blocked += 1
    }
  }
  return [...map.values()].sort((a, b) => a.role.localeCompare(b.role))
}

function statusLabel(status) {
  const labels = {
    passed: 'Pass',
    failed: 'Failed',
    blocked: 'Blocked',
    pending: 'Pending',
    incomplete: 'Incomplete',
    not_run: 'Not executed',
    skipped: 'Skipped',
  }
  const st = String(status || 'not_run').toLowerCase()
  return labels[st] || st
}

/** ASA orange from theme.css when the env value is missing or not a hex color. */
function companyPrimaryColor() {
  const raw = process.env.QA_COMPANY_PRIMARY_COLOR?.trim() || '#EA580C'
  return /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(raw) ? raw : '#EA580C'
}

function statusClass(status) {
  const st = String(status || 'not_run').toLowerCase()
  if (st === 'passed') return 'status-pass'
  if (st === 'failed') return 'status-fail'
  if (st === 'blocked') return 'status-blocked'
  if (st === 'pending') return 'status-pending'
  if (st === 'incomplete') return 'status-incomplete'
  return 'status-neutral'
}

function testerNoteItems(s) {
  const raw = s.tester_notes
  const list = Array.isArray(raw) ? raw : raw ? [raw] : []
  return list.map((item) => String(item).trim()).filter(Boolean)
}

const STATUS_ORDER = ['not_run', 'passed', 'failed', 'blocked', 'pending', 'incomplete', 'skipped']

function statusOptions(current) {
  const st = String(current || 'not_run').toLowerCase()
  return STATUS_ORDER.map(
    (value) =>
      `<option value="${value}"${value === st ? ' selected' : ''}>${escapeHtml(statusLabel(value))}</option>`,
  ).join('')
}

function editPlain(field, value, tag, className = 'edit-text') {
  return `<${tag} class="${className}" contenteditable="true" data-field="${field}" spellcheck="true">${escapeHtml(value || '')}</${tag}>`
}

function buildCard(s, doc, options = {}) {
  const shots = (s.screenshots || [])
    .map((rel) => {
      const abs = path.join(casesRoot, rel)
      if (!fs.existsSync(abs)) return null
      const href = options.shotPrefix
        ? `${options.shotPrefix}${String(rel).split(path.sep).join('/')}`
        : path.relative(reportsDir, abs).split(path.sep).join('/')
      return { rel, href: escapeHtml(href) }
    })
    .filter(Boolean)

  const editing = Boolean(options.editable)
  const records = stepLines(s.steps, s.prerequisites)
  const stepsList = records
    .map((step) => {
      const pre = step.prerequisite
        ? `<div class="step-prereq"><span class="muted">Prerequisite</span> ${escapeHtml(step.prerequisite)}</div>`
        : ''
      return `<li>${pre}${escapeHtml(step.text)}</li>`
    })
    .join('')
  const shotHtml = shots.length
    ? `<div class="card-shots">${shots
        .map(
          (sh) =>
            `<figure class="shot"><img src="${sh.href}" alt="Evidence ${escapeHtml(caseIdLabel(s))}" /><figcaption>${escapeHtml(path.basename(sh.rel))}</figcaption></figure>`,
        )
        .join('')}</div>`
    : ''
  const stepsBlock = editing
    ? `<label class="edit-label">Steps, one per line<textarea class="edit-box" data-field="steps">${escapeHtml(records.map((step) => step.text).join('\n'))}</textarea></label>`
    : stepsList
      ? `<details class="steps" open><summary>Test steps</summary><ol class="steps-list">${stepsList}</ol></details>`
      : ''
  const testerNotes = testerNoteItems(s)
  const remarksHtml = editing
    ? `<dt>Technical remarks</dt><dd class="remarks">${editPlain('remarks', s.remarks, 'div')}</dd>`
    : s.remarks && String(s.remarks).trim()
      ? `<dt>Technical remarks</dt><dd class="remarks">${escapeHtml(s.remarks)}</dd>`
      : ''
  const testerNotesHtml = editing
    ? `<dt>Suggestions or observations</dt><dd class="tester-notes"><label class="edit-label">One note per line<textarea class="edit-box" data-field="tester_notes">${escapeHtml(testerNotes.join('\n'))}</textarea></label></dd>`
    : testerNotes.length
      ? `<dt>Suggestions or observations</dt><dd class="tester-notes"><ul class="steps-list">${testerNotes.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul></dd>`
      : ''
  const descriptionHtml = editing
    ? editPlain('description', s.description, 'h3', 'case-title edit-text')
    : `<h3 class="case-title">${escapeHtml(s.description)}</h3>`
  const roleHtml = editing
    ? `<p class="case-role"><span class="muted">Role</span> ${editPlain('role', s.role, 'span')}</p>`
    : `<p class="case-role"><span class="muted">Role</span> ${escapeHtml(roleForScenario(s, doc))}</p>`
  const expectedHtml = editing
    ? editPlain('expected_result', s.expected_result, 'div')
    : escapeHtml(s.expected_result || '—')
  const actualHtml = editing
    ? editPlain('actual_result', s.actual_result, 'div')
    : escapeHtml(s.actual_result || '—')
  const statusSelect = editing
    ? `<select class="edit-status edit-only" data-field="status">${statusOptions(s.status)}</select>`
    : ''
  const brd = s.brd_reference
  const brdBlock =
    brd && Array.isArray(brd.requirements) && brd.requirements.length
      ? `<div class="case-brd-ref"><p class="case-brd-ref__head"><span class="muted">BRD traceability</span></p><p class="case-brd-ref__doc"><strong>${escapeHtml(brd.document_id || '')}</strong> · ${escapeHtml(brd.document_label || brd.document_title || 'BRD')}</p><p class="case-brd-ref__arch">Architecture ${escapeHtml(brd.architecture_module || '')} — ${escapeHtml(brd.module_label || '')}</p><ul class="case-brd-ref__reqs">${brd.requirements
          .map(
            (row) =>
              `<li><code>${escapeHtml(row.id || '')}</code> ${escapeHtml(row.statement || '')}</li>`,
          )
          .join('')}</ul></div>`
      : ''

  const blockClass = shots.length ? 'case-block case-block--has-shots' : 'case-block'
  return `<div class="${blockClass}"><article class="case-card ${statusClass(s.status)}" data-case-id="${escapeHtml(s.test_case_id)}"><header class="case-card__head"><p class="case-id">${escapeHtml(caseIdLabel(s))}</p><span class="badge-wrap"><span class="badge ${statusClass(s.status)}">${escapeHtml(statusLabel(s.status))}</span>${statusSelect}</span></header>${descriptionHtml}${roleHtml}${brdBlock}${stepsBlock}<dl class="case-fields"><dt>Expected</dt><dd>${expectedHtml}</dd><dt>Actual</dt><dd>${actualHtml}</dd>${remarksHtml}${testerNotesHtml}</dl></article>${shotHtml}</div>`
}

function buildHtml(doc, meta, options = {}) {
  const rows = summarizeByRole(doc.scenarios)
  const ledgerUpdated = doc.updated_at
    ? new Date(doc.updated_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
    : '—'
  const execRows = rows
    .map(
      (r) => `<tr>
        <td>${escapeHtml(r.role)}</td>
        <td class="num">${r.total}</td>
        <td class="num">${r.executed}</td>
        <td class="num">${r.notExecuted}</td>
        <td class="num">${r.pending}</td>
        <td class="num">${r.incomplete}</td>
      </tr>`,
    )
    .join('')
  const outcomeRows = rows
    .map(
      (r) => `<tr>
        <td>${escapeHtml(r.role)}</td>
        <td class="num">${r.pass}</td>
        <td class="num">${r.failed}</td>
        <td class="num">${r.blocked}</td>
      </tr>`,
    )
    .join('')
  const cards = doc.scenarios.map((s) => buildCard(s, doc, options)).join('\n')
  const editing = Boolean(options.editable)
  const titleHtml = editing
    ? editPlain('title', meta.title, 'h1', 'edit-text')
    : `<h1>${escapeHtml(meta.title)}</h1>`
  const testerHtml = editing
    ? editPlain('tester', meta.tester, 'strong')
    : `<strong>${escapeHtml(meta.tester)}</strong>`
  const dateHtml = editing
    ? editPlain('date', meta.date, 'strong')
    : `<strong>${escapeHtml(meta.date)}</strong>`
  const editBar = editing
    ? `<div class="edit-bar edit-only"><p>Edit the fields, then Save. This writes <code>test-cases/test-scenarios.json</code>. To attach PNG files you added by hand, run <code>npm run update:screenshots</code>.</p><button type="button" id="save-report">Save</button><span id="save-state"></span></div>`
    : ''
  const editScript = editing ? editClientScript() : ''

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(meta.title)}</title>
  <style>
    :root { --ink:#1c1917; --muted:#64748b; --line:#e2e8f0; --company:${meta.company}; --pass:#15803d; --fail:#dc2626; }
    * { box-sizing: border-box; }
    body { margin:0; font-family:"Segoe UI",system-ui,sans-serif; color:var(--ink); background:#fff; line-height:1.45; font-size:11pt; }
    .sheet { max-width:920px; margin:0 auto; padding:28px 32px 48px; background:#fff; min-height:100vh; }
    .report-header { border-bottom:3px solid var(--company); padding-bottom:18px; margin-bottom:24px; }
    .report-header h1 { margin:0 0 10px; font-size:1.65rem; color:var(--company); }
    .report-meta { display:flex; flex-wrap:wrap; gap:8px 28px; color:var(--muted); }
    .report-meta strong { color:var(--ink); }
    .report-sub { margin-top:8px; font-size:9.5pt; color:var(--muted); }
    h2.section-title { margin:28px 0 12px; font-size:1rem; text-transform:uppercase; letter-spacing:.06em; color:var(--ink); border-bottom:2px solid var(--company); padding-bottom:6px; }
    table.summary { width:100%; border-collapse:collapse; margin-bottom:20px; font-size:10pt; }
    table.summary th, table.summary td { border:1px solid var(--line); padding:8px 10px; text-align:left; background:#fff; }
    table.summary th { color:var(--ink); font-weight:700; background:#f8fafc; }
    table.summary td.num { text-align:center; }
    .cases { display:flex; flex-direction:column; gap:16px; }
    .case-block { display:flex; flex-direction:column; gap:10px; }
    .case-block--has-shots .case-card { margin-bottom:0; }
    .case-block--has-shots .card-shots { margin-top:0; }
    .case-card { border:1px solid var(--line); border-radius:8px; padding:16px 18px; background:#fff; }
    dl.case-fields dd.tester-notes ul { margin:0; padding-left:18px; }
    .case-card.status-fail { border:2px solid var(--fail); background:#fff; }
    .case-card__head { display:flex; justify-content:space-between; align-items:center; gap:12px; }
    .case-id { margin:0; font-weight:700; color:var(--ink); }
    .case-title { margin:6px 0 8px; font-size:12pt; color:var(--ink); }
    .muted { color:var(--muted); margin-right:6px; }
    .case-role { margin:0 0 4px; }
    .case-brd-ref { margin:0 0 10px; padding:8px 10px; border:1px solid var(--line); border-radius:6px; background:#f8fafc; font-size:10pt; }
    .case-brd-ref p { margin:0 0 4px; }
    .case-brd-ref__arch { color:var(--muted); }
    .case-brd-ref__reqs { margin:8px 0 0; padding-left:18px; }
    .case-brd-ref__reqs li { margin-bottom:4px; }
    .badge { font-size:9pt; font-weight:700; text-transform:uppercase; padding:3px 10px; border-radius:999px; background:#78716c; color:#fff; }
    .badge.status-pass { background:var(--pass); color:#fff; }
    .badge.status-fail { background:var(--fail); color:#fff; }
    .badge.status-blocked { background:#a16207; color:#fff; }
    .badge.status-pending { background:#1d4ed8; color:#fff; }
    .badge.status-incomplete { background:#7c3aed; color:#fff; }
    .badge.status-neutral { background:#78716c; color:#fff; }
    dl.case-fields { margin:10px 0 0; display:grid; grid-template-columns:auto 1fr; gap:4px 12px; }
    dl.case-fields dt { margin:0; font-weight:700; color:var(--muted); }
    dl.case-fields dd { margin:0; color:var(--ink); }
    dl.case-fields dd.remarks { white-space:pre-wrap; }
    details.steps { margin:10px 0; border:1px solid var(--line); border-radius:6px; padding:8px 12px; background:#fff; }
    details.steps summary { color:var(--ink); font-weight:700; }
    .steps-list { margin:8px 0 0; padding-left:1.25rem; }
    .step-prereq { color:var(--muted); font-size:9.5pt; margin-bottom:2px; }
    .card-shots { display:grid; grid-template-columns:1fr; gap:12px; margin-top:12px; }
    .shot { margin:0; border:1px solid var(--line); border-radius:6px; overflow:hidden; background:#fff; break-inside:avoid; page-break-inside:avoid; }
    .shot img { display:block; width:100%; height:auto; max-width:100%; background:#fff; }
    .shot figcaption { font-size:8pt; color:var(--muted); padding:6px 8px; border-top:1px solid var(--line); word-break:break-all; }
    table.signoff { margin-top:32px; break-inside:avoid; }
    table.signoff td.signature { height:64px; }
    .print-hint { margin-top:32px; font-size:9pt; color:var(--muted); text-align:center; }
    .badge-wrap { display:flex; align-items:center; gap:8px; }
    .edit-bar { position:sticky; top:0; z-index:2; display:flex; flex-wrap:wrap; align-items:center; gap:12px; margin:-28px -32px 24px; padding:12px 32px; background:#fff7ed; border-bottom:3px solid var(--company); }
    .edit-bar p { margin:0; flex:1; min-width:220px; font-size:10pt; }
    .edit-bar button { font:inherit; font-weight:700; background:var(--company); color:#fff; border:0; border-radius:6px; padding:8px 16px; cursor:pointer; }
    .edit-text:focus, .edit-box:focus, .edit-status:focus { outline:2px solid var(--company); }
    .edit-label { display:block; margin:10px 0; font-weight:700; color:var(--muted); font-size:10pt; }
    .edit-box { display:block; width:100%; margin-top:4px; min-height:4.5em; font:inherit; color:var(--ink); padding:8px; border:1px solid var(--line); border-radius:6px; }
    #save-state { font-size:10pt; color:var(--muted); }
    @page { margin:16mm 14mm; }
    @media print {
      body, .sheet, .case-card, .case-card.status-fail { background:#fff; }
      body { font-size:10pt; line-height:1.4; orphans:3; widows:3; }
      .sheet { max-width:none; min-height:0; padding:0; }
      .report-header { margin-bottom:14pt; padding-bottom:12pt; break-after:avoid; page-break-after:avoid; }
      table.summary { break-inside:avoid; page-break-inside:avoid; margin-bottom:12pt; }
      table.summary th, table.summary td { padding:6px 8px; }
      .cases { display:block; gap:0; }
      .case-block {
        display:block;
        margin:0 0 14pt;
        padding:0 0 12pt;
        border-bottom:1px solid var(--line);
        break-inside:auto;
        page-break-inside:auto;
      }
      .case-block:last-child { border-bottom:none; }
      .case-card {
        break-inside:auto;
        page-break-inside:auto;
        padding:10pt 0 8pt;
        border:none;
        border-radius:0;
      }
      .case-card.status-fail { border:none; padding-left:0; border-left:3pt solid var(--fail); margin-left:0; }
      .case-card__head { break-after:avoid; page-break-after:avoid; }
      .case-title { margin:4pt 0 6pt; }
      dl.case-fields { gap:3pt 10pt; margin-top:8pt; }
      details.steps { break-inside:auto; margin:8pt 0; padding:6pt 10pt; }
      .case-brd-ref { break-inside:avoid; page-break-inside:avoid; font-size:9pt; }
      .card-shots {
        display:block;
        margin:8pt 0 0;
        padding:0;
        gap:0;
      }
      .shot {
        break-inside:avoid;
        page-break-inside:avoid;
        -webkit-column-break-inside:avoid;
        margin:0 0 10pt;
        border-radius:4px;
        overflow:visible;
      }
      .shot:last-child { margin-bottom:0; }
      .shot img {
        display:block;
        width:auto;
        max-width:100%;
        height:auto;
        max-height:9.25in;
        margin:0 auto;
        object-fit:contain;
        break-inside:avoid;
        page-break-inside:avoid;
      }
      .shot figcaption { padding:4pt 6pt; font-size:7.5pt; break-inside:avoid; page-break-inside:avoid; }
      .print-hint, .edit-bar, .edit-only { display:none; }
      h2.section-title { margin:14pt 0 8pt; break-after:avoid; page-break-after:avoid; }
      h2.section-title--cases { break-before:page; page-break-before:always; margin-top:0; }
      table.signoff { margin-top:18pt; break-inside:avoid; page-break-inside:avoid; }
      table.signoff td.signature { height:40pt; }
      .badge { -webkit-print-color-adjust:exact; print-color-adjust:exact; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <header class="report-header">
      ${editBar}
      ${titleHtml}
      <div class="report-meta">
        <span><span class="muted">Tester</span> ${testerHtml}</span>
        <span><span class="muted">Report date</span> ${dateHtml}</span>
      </div>
      <p class="report-sub">Test ledger last updated ${escapeHtml(ledgerUpdated)} · ${doc.scenarios.length} scenarios</p>
    </header>
    <h2 class="section-title">Execution summary</h2>
    <table class="summary">
      <thead><tr><th>Role</th><th># of test cases</th><th>Executed</th><th>Not executed</th><th>Pending</th><th>Incomplete</th></tr></thead>
      <tbody>${execRows}</tbody>
    </table>
    <h2 class="section-title">Outcome summary</h2>
    <table class="summary">
      <thead><tr><th>Role</th><th>Pass</th><th>Failed</th><th>Blocked</th></tr></thead>
      <tbody>${outcomeRows}</tbody>
    </table>
    <h2 class="section-title section-title--cases">Test cases</h2>
    <div class="cases">${cards}</div>
    <table class="summary signoff">
      <thead><tr><th>Action</th><th>Executed by</th><th>Signature</th><th>Date</th></tr></thead>
      <tbody>
        <tr>
          <td>QA Testing</td>
          <td>${escapeHtml(meta.tester)}</td>
          <td class="signature"></td>
          <td>${escapeHtml(meta.date)}</td>
        </tr>
      </tbody>
    </table>
    <p class="print-hint">Use the browser Print dialog and choose Save as PDF.</p>
  </div>
  ${editScript}
</body>
</html>`
}

function editClientScript() {
  return `<script>
    const state = document.getElementById('save-state')
    document.querySelectorAll('.edit-status').forEach((select) => {
      select.addEventListener('change', () => {
        const badge = select.closest('.case-card').querySelector('.badge')
        if (badge) badge.textContent = select.selectedOptions[0].textContent
      })
    })
    function fieldValue(root, name) {
      const node = root.querySelector('[data-field="' + name + '"]')
      if (!node) return ''
      if (node.tagName === 'TEXTAREA' || node.tagName === 'SELECT') return node.value
      return (node.innerText || '').trim()
    }
    function lines(value) {
      return String(value || '').split(/\\r?\\n/).map((line) => line.trim()).filter(Boolean)
    }
    document.getElementById('save-report').addEventListener('click', async () => {
      const scenarios = [...document.querySelectorAll('[data-case-id]')].map((card) => ({
        test_case_id: card.getAttribute('data-case-id'),
        description: fieldValue(card, 'description'),
        role: fieldValue(card, 'role'),
        status: fieldValue(card, 'status'),
        steps: lines(fieldValue(card, 'steps')),
        expected_result: fieldValue(card, 'expected_result'),
        actual_result: fieldValue(card, 'actual_result'),
        remarks: fieldValue(card, 'remarks'),
        tester_notes: lines(fieldValue(card, 'tester_notes')),
      }))
      state.textContent = 'Saving…'
      const res = await fetch('/api/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: fieldValue(document, 'title'),
          tester: fieldValue(document, 'tester'),
          date: fieldValue(document, 'date'),
          scenarios,
        }),
      })
      if (!res.ok) {
        state.textContent = 'Save failed.'
        return
      }
      state.textContent = 'Saved.'
      location.reload()
    })
  </script>`
}

export function scenariosPath() {
  return scenariosFile
}

export function readScenarios() {
  if (!fs.existsSync(scenariosFile)) {
    throw new Error(
      'Missing test-cases/test-scenarios.json. Copy test-cases/test-scenarios.example.json to that path first.',
    )
  }
  return JSON.parse(fs.readFileSync(scenariosFile, 'utf8'))
}

export function writeScenarios(doc) {
  doc.updated_at = new Date().toISOString()
  fs.writeFileSync(scenariosFile, `${JSON.stringify(doc, null, 2)}\n`, 'utf8')
}

export function reportMeta(doc) {
  const saved = doc.report || {}
  return {
    title: saved.title || process.env.QA_REPORT_TITLE?.trim() || doc.title || 'QA Testing Report',
    tester: saved.tester || process.env.QA_TESTER?.trim() || 'QA Team',
    date:
      saved.date ||
      process.env.QA_DATE?.trim() ||
      new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }),
    company: companyPrimaryColor(),
  }
}

function roleChoices(doc) {
  const names = []
  const push = (name) => {
    const value = String(name || '').trim()
    if (value && !names.includes(value)) names.push(value)
  }
  for (const name of doc.roles || []) push(name)
  for (const row of doc.scenarios || []) push(row.role || row.role_code)
  return names
}

function summaryTables(doc) {
  const rows = summarizeByRole(doc.scenarios)
  const cell = 'border border-slate-200 px-3 py-2'
  const head = 'border border-slate-200 bg-slate-50 px-3 py-2 text-left font-semibold'
  const num = `${cell} text-center`
  const execRows = rows
    .map(
      (r) => `<tr>
        <td class="${cell}">${escapeHtml(r.role)}</td>
        <td class="${num}">${r.total}</td>
        <td class="${num}">${r.executed}</td>
        <td class="${num}">${r.notExecuted}</td>
        <td class="${num}">${r.pending}</td>
        <td class="${num}">${r.incomplete}</td>
      </tr>`,
    )
    .join('')
  const outcomeRows = rows
    .map(
      (r) => `<tr>
        <td class="${cell}">${escapeHtml(r.role)}</td>
        <td class="${num}">${r.pass}</td>
        <td class="${num}">${r.failed}</td>
        <td class="${num}">${r.blocked}</td>
      </tr>`,
    )
    .join('')
  return `<section class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 class="text-sm font-semibold uppercase tracking-wide text-slate-500">Execution summary</h2>
      <table class="mt-3 w-full border-collapse text-sm">
        <thead><tr><th class="${head}">Role</th><th class="${head}"># of test cases</th><th class="${head}">Executed</th><th class="${head}">Not executed</th><th class="${head}">Pending</th><th class="${head}">Incomplete</th></tr></thead>
        <tbody>${execRows}</tbody>
      </table>
    </section>
    <section class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 class="text-sm font-semibold uppercase tracking-wide text-slate-500">Outcome summary</h2>
      <table class="mt-3 w-full border-collapse text-sm">
        <thead><tr><th class="${head}">Role</th><th class="${head}">Pass</th><th class="${head}">Failed</th><th class="${head}">Blocked</th></tr></thead>
        <tbody>${outcomeRows}</tbody>
      </table>
    </section>`
}

function editArea(label, field, value, hint) {
  const hintHtml = hint
    ? `<span class="mt-1 block font-normal normal-case tracking-normal text-slate-400">${escapeHtml(hint)}</span>`
    : ''
  return `<label class="mb-3 block text-xs font-semibold uppercase tracking-wide text-slate-500">${escapeHtml(label)}${hintHtml}<textarea data-field="${field}" class="mt-1.5 min-h-24 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal normal-case tracking-normal text-slate-900 shadow-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-200">${escapeHtml(value || '')}</textarea></label>`
}

function buildEditableHtml(doc, meta, options) {
  const names = roleChoices(doc)
  const inputClass =
    'mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal normal-case tracking-normal text-slate-900 shadow-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-200'
  const cards = doc.scenarios
    .map((s) => {
      const shots = (s.screenshots || [])
        .map((rel) => {
          const abs = path.join(casesRoot, rel)
          if (!fs.existsSync(abs)) return null
          const href = options.shotPrefix
            ? `${options.shotPrefix}${String(rel).split(path.sep).join('/')}`
            : path.relative(reportsDir, abs).split(path.sep).join('/')
          return { rel, href }
        })
        .filter(Boolean)
      const shotHtml = shots.length
        ? `<div class="mt-4 grid gap-3 sm:grid-cols-2">${shots
            .map(
              (sh) =>
                `<figure class="overflow-hidden rounded-xl border border-slate-200 bg-slate-50"><img class="h-40 w-full object-cover" src="${escapeHtml(sh.href)}" alt="Evidence ${escapeHtml(caseIdLabel(s))}" /><figcaption class="px-2 py-2 text-xs text-slate-500">${escapeHtml(path.basename(sh.rel))}</figcaption></figure>`,
            )
            .join('')}</div>`
        : ''
      const currentRole = String(s.role || s.role_code || '')
      const roleOptions = [`<option value="">Select a role</option>`]
        .concat(
          names.map(
            (name) =>
              `<option value="${escapeHtml(name)}"${name === currentRole ? ' selected' : ''}>${escapeHtml(name)}</option>`,
          ),
        )
        .join('')
      const failed = String(s.status || '').toLowerCase() === 'failed'
      const cardClass = failed
        ? 'rounded-2xl border border-rose-300 bg-white p-5 shadow-sm'
        : 'rounded-2xl border border-slate-200 bg-white p-5 shadow-sm'
      return `<article class="${cardClass}" data-case-id="${escapeHtml(s.test_case_id)}">
        <div class="mb-4 flex items-start justify-between gap-3">
          <div>
            <p class="text-xs font-semibold uppercase tracking-wide text-orange-600">${escapeHtml(caseIdLabel(s))}</p>
          </div>
          <label class="block text-xs font-semibold uppercase tracking-wide text-slate-500">Status<select data-field="status" class="${inputClass}">${statusOptions(s.status)}</select></label>
        </div>
        ${editArea('Description', 'description', s.description)}
        <label class="mb-3 block text-xs font-semibold uppercase tracking-wide text-slate-500">Role<select data-field="role" class="${inputClass}">${roleOptions}</select></label>
        ${editArea('Steps', 'steps', stepLines(s.steps, s.prerequisites).map((step) => step.text).join('\n'), 'One step per line. Each step’s prerequisite is edited on the ledger page.')}
        <div class="grid gap-4 md:grid-cols-2">
          ${editArea('Expected', 'expected_result', s.expected_result)}
          ${editArea('Actual', 'actual_result', s.actual_result)}
        </div>
        ${editArea('Remarks', 'remarks', s.remarks, 'The test run writes this when a case fails or is blocked.')}
        ${editArea('Suggestions or observations', 'tester_notes', testerNoteItems(s).join('\n'), 'One note per line.')}
        ${shotHtml}
      </article>`
    })
    .join('\n')

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(meta.title)}</title>
  <script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"></script>
</head>
<body class="min-h-screen bg-slate-100 text-slate-900 antialiased">
  <header class="sticky top-0 z-10 border-b border-slate-200 bg-white/90 backdrop-blur">
    <div class="mx-auto flex max-w-5xl items-center justify-between gap-4 px-6 py-4">
      <div class="min-w-0">
        <h1 class="text-lg font-semibold outline-none" contenteditable="true" data-field="title" spellcheck="true">${escapeHtml(meta.title)}</h1>
        <p class="text-sm text-slate-500">Save writes the ledger and rebuilds the print report.</p>
      </div>
      <div class="flex items-center gap-3">
        <span id="save-state" class="text-sm text-slate-500"></span>
        <button type="button" id="save-report" class="rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-orange-500">Save</button>
      </div>
    </div>
  </header>
  <main class="mx-auto max-w-5xl space-y-4 px-6 py-6">
    <section class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 class="text-sm font-semibold text-slate-900">Report</h2>
      <div class="mt-4 grid gap-4 md:grid-cols-2">
        <label class="block text-xs font-semibold uppercase tracking-wide text-slate-500">Tester<input data-field="tester" value="${escapeHtml(meta.tester)}" class="${inputClass}" /></label>
        <label class="block text-xs font-semibold uppercase tracking-wide text-slate-500">Report date<input data-field="date" value="${escapeHtml(meta.date)}" class="${inputClass}" /></label>
      </div>
    </section>
    ${summaryTables(doc)}
    <div class="space-y-4">${cards}</div>
  </main>
  <script>
    const state = document.getElementById('save-state')
    function fieldValue(root, name) {
      const node = root.querySelector('[data-field="' + name + '"]')
      if (!node) return ''
      const tag = node.tagName
      if (tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'INPUT') return node.value
      return (node.innerText || '').trim()
    }
    function lines(value) {
      return String(value || '').split(/\\r?\\n/).map((line) => line.trim()).filter(Boolean)
    }
    document.getElementById('save-report').addEventListener('click', async () => {
      const scenarios = [...document.querySelectorAll('[data-case-id]')].map((card) => ({
        test_case_id: card.getAttribute('data-case-id'),
        description: fieldValue(card, 'description'),
        role: fieldValue(card, 'role'),
        status: fieldValue(card, 'status'),
        steps: lines(fieldValue(card, 'steps')),
        expected_result: fieldValue(card, 'expected_result'),
        actual_result: fieldValue(card, 'actual_result'),
        remarks: fieldValue(card, 'remarks'),
        tester_notes: lines(fieldValue(card, 'tester_notes')),
      }))
      state.textContent = 'Saving…'
      const res = await fetch('/api/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: fieldValue(document, 'title'),
          tester: fieldValue(document, 'tester'),
          date: fieldValue(document, 'date'),
          scenarios,
        }),
      })
      if (!res.ok) {
        state.textContent = 'Save failed.'
        return
      }
      state.textContent = 'Saved.'
      location.reload()
    })
  </script>
</body>
</html>`
}

/** Write the print report. Pass { editable, shotPrefix } for the in-browser editor. */
export function renderReport(doc, options = {}) {
  const meta = reportMeta(doc)
  if (options.editable) return buildEditableHtml(doc, meta, options)
  return buildHtml(doc, meta, options)
}

export function writeQaReport(doc, options = {}) {
  fs.mkdirSync(reportsDir, { recursive: true })
  const outFile = path.join(reportsDir, 'qa-test-report.html')
  fs.writeFileSync(outFile, renderReport(doc, options), 'utf8')
  return outFile
}

export const casesRootDir = casesRoot
export const STATUS_VALUES = new Set(STATUS_ORDER)

function isDirectRun() {
  const entry = process.argv[1]
  if (!entry) return false
  return import.meta.url === pathToFileURL(entry).href
}

if (isDirectRun()) {
  const doc = readScenarios()
  const outFile = writeQaReport(doc)
  console.log(`Report written: ${outFile}`)
}
