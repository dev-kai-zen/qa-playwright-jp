import { saveCaseScreenshot } from "./save-screenshot.js";
import { writeLedgerOutcome } from "./write-ledger-outcome.js";

/** Save a proof screenshot. Same file name pattern as saveCaseScreenshot. */
export async function shots(page, caseId, screenshotName, shotsFolder) {
  return saveCaseScreenshot(page, caseId, screenshotName, shotsFolder);
}

/** Ledger status passed. Call this at the end of a test that met the expectation. */
export async function markPassedCase(caseId, reason) {
  writeLedgerOutcome(caseId, {
    status: "passed",
    actual_result: String(reason || "Expected result met.").trim(),
    remarks: "",
  });
}

/**
 * Ledger status blocked. The screen cannot be tested (wrong role, no rows).
 * Return from the test after this so Playwright exits cleanly.
 */
export async function markBlockedCase(caseId, reason) {
  writeLedgerOutcome(caseId, {
    status: "blocked",
    actual_result: String(reason).trim(),
    remarks: "",
  });
}

/**
 * Ledger status incomplete. The case or script is not ready to judge pass or fail.
 * Return from the test after this so Playwright exits cleanly.
 */
export async function markIncompleteCase(caseId, reason) {
  writeLedgerOutcome(caseId, {
    status: "incomplete",
    actual_result: String(reason).trim(),
    remarks: "",
  });
}
