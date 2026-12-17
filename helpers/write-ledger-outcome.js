import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const casesRoot = path.join(
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."),
  "test-cases",
);

/**
 * Optional outcome override read by scripts/run-test-case-id.js after Playwright.
 * @param {{ status: 'passed'|'failed'|'blocked'|'incomplete', actual_result?: string, remarks?: string }} outcome
 */
export function writeLedgerOutcome(caseId, outcome) {
  const file = path.join(casesRoot, caseId, "ledger-outcome.json");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(outcome, null, 2)}\n`, "utf8");
}