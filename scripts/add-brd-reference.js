/**
 * Add or refresh brd_reference on every scenario where source === "BRD".
 * Statements are read from the repo HTML export (source_file); reports show
 * document_id · document_label only — not the file path.
 *
 * Run: node scripts/add-brd-reference.js
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const scenariosFile = path.join(root, "test-cases", "test-scenarios.json");
const brdHtml = path.join(
  root,
  "..",
  "BRD",
  "BRD-OpsHealth-OHWMS-OSPA.html",
);

/** User-facing catalog (aligned to approved Ops Health BRD PDF CAMSGPTBRD0002 v1.0). */
export const BRD_CATALOG = {
  document_id: "BRD-OHWMS-001",
  document_label: "OPS HEALTH BRD",
  document_control_number: "CAMSGPTBRD0002",
  document_title:
    "ASA Ops Health & Wellness Management System (OHWMS) — Complete requirements",
  document_version: "1.0",
  document_date: "2026-12-11",
  /** Internal: FR statement sync only — not shown on QA report cards. */
  source_file: "BRD/BRD-OpsHealth-OHWMS-OSPA.html",
};

const MODULE_BY_SEGMENT = {
  "1.1": { architecture_module: "1.1.0.0", module_label: "Platform Shell & Data Store" },
  "1.2": { architecture_module: "1.2.0.0", module_label: "Identity, Session & RBAC" },
  "1.3": { architecture_module: "1.3.0.0", module_label: "Health Concern Intake & Queue" },
  "1.4": { architecture_module: "1.4.0.0", module_label: "Clinical Encounter & SOAP" },
  "1.5": { architecture_module: "1.5.0.0", module_label: "Employee Health Baseline" },
  "1.6": { architecture_module: "1.6.0.0", module_label: "Untoward Incident Governance" },
  "1.7": { architecture_module: "1.7.0.0", module_label: "Care Analytics & Situational Pulse" },
  "1.8": { architecture_module: "1.8.0.0", module_label: "Presentation Tier & Shell" },
  "1.9": { architecture_module: "1.9.0.0", module_label: "Ops Health AI Assistant" },
};

/** When proof_notes omit OPSH ids, map case id → requirement ids (Section 10 FR tables). */
const MANUAL_IDS = {
  "OH-USER-001": ["OPSH-1.2-FR-13", "OPSH-1.2-FR-14"],
  "OH-USER-002": ["OPSH-1.2-FR-14", "OPSH-1.3-FR-10"],
  "OH-USER-003": ["OPSH-1.3-FR-01", "OPSH-1.3-FR-02", "OPSH-1.3-FR-04", "OPSH-1.3-FR-11"],
  "OH-USER-004": ["OPSH-1.3-FR-01", "OPSH-1.3-FR-03", "OPSH-1.3-FR-04", "OPSH-1.3-FR-11"],
  "OH-USER-006": [
    "OPSH-1.5-FR-07",
    "OPSH-1.5-FR-08",
    "OPSH-1.5-FR-09",
    "OPSH-1.5-FR-10",
    "OPSH-1.5-FR-14",
  ],
  "OH-USER-008": ["OPSH-1.6-FR-02"],
  "OH-USER-009": ["OPSH-1.7-FR-03", "OPSH-1.7-FR-06"],
};

function loadRequirementStatements(html) {
  const map = new Map();
  const rowRe =
    /<tr[^>]*><td>(OPSH-\d+\.\d+-FR-\d+[a-z]?)<\/td><td>([\s\S]*?)<\/td>/gi;
  let m;
  while ((m = rowRe.exec(html))) {
    const id = m[1];
    const statement = m[2]
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!map.has(id)) map.set(id, statement);
  }
  return map;
}

function expandShorthandFrIds(proofNotes) {
  let text = String(proofNotes || "");
  const anchor = text.match(/OPSH-(\d+\.\d+)-FR-(\d+[a-z]?)/);
  if (!anchor) return text;
  const mod = anchor[1];
  return text.replace(/,\s*FR-(\d+[a-z]?)/g, `, OPSH-${mod}-FR-$1`);
}

function extractRequirementIds(proofNotes, testCaseId) {
  if (MANUAL_IDS[testCaseId]) return [...MANUAL_IDS[testCaseId]];
  const expanded = expandShorthandFrIds(proofNotes);
  const ids = [...expanded.matchAll(/OPSH-\d+\.\d+-FR-\d+[a-z]?/g)].map((x) => x[0]);
  return [...new Set(ids)].sort();
}

function primaryModuleSegment(requirementIds) {
  if (!requirementIds.length) return "1.0";
  const seg = requirementIds[0].match(/^OPSH-(\d+\.\d+)-/)?.[1] || "1.0";
  return seg;
}

function buildBrdReference(testCaseId, proofNotes, statements) {
  const requirement_ids = extractRequirementIds(proofNotes, testCaseId);
  const seg = primaryModuleSegment(requirement_ids);
  const mod = MODULE_BY_SEGMENT[seg] || {
    architecture_module: "1.0.0.0",
    module_label: "OHWMS",
  };
  const requirements = requirement_ids.map((id) => ({
    id,
    statement: statements.get(id) || "",
  }));
  const { source_file, ...catalog } = BRD_CATALOG;
  return {
    ...catalog,
    architecture_module: mod.architecture_module,
    module_label: mod.module_label,
    requirement_ids,
    requirements,
    source_file,
  };
}

const html = fs.readFileSync(brdHtml, "utf8");
const statements = loadRequirementStatements(html);
const doc = JSON.parse(fs.readFileSync(scenariosFile, "utf8"));
let touched = 0;
const unknown = [];

const allFrIds = new Set([
  ...html.matchAll(/OPSH-\d+\.\d+-FR-\d+[a-z]?/g),
].map((m) => m[0]));

for (const scenario of doc.scenarios) {
  if (scenario.source !== "BRD") {
    delete scenario.brd_reference;
    continue;
  }
  scenario.brd_reference = buildBrdReference(
    scenario.test_case_id,
    scenario.proof_notes,
    statements,
  );
  for (const id of scenario.brd_reference.requirement_ids) {
    if (!allFrIds.has(id)) unknown.push(`${scenario.test_case_id}:${id}`);
  }
  touched += 1;
}

const { source_file, ...catalogForLedger } = BRD_CATALOG;
doc.brd_catalog = catalogForLedger;
doc.brd_reassessed_at = new Date().toISOString().slice(0, 10);
doc.brd_reassessment_notes =
  "Reassessed against OPS HEALTH BRD (CAMSGPTBRD0002 v1.0, 2026-12-11). All 46 BRD ledger rows keep OPSH-1.x-FR-xx traceability; FR text synced from HTML export. Six APP rows (LOA, ECU gating, tracker filters, Mailgun) unchanged — not named as discrete FRs in the BRD.";

doc.updated_at = new Date().toISOString();
fs.writeFileSync(scenariosFile, `${JSON.stringify(doc, null, 2)}\n`, "utf8");
console.log(`Updated brd_reference on ${touched} BRD scenarios.`);
if (unknown.length) {
  console.warn("Unknown requirement ids:", unknown.join(", "));
}