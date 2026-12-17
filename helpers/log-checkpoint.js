import { writeSync } from "node:fs";

/** Print a checkpoint in the terminal while the test is still running. */
export function logCheckpoint(message) {
  const line = String(message ?? "").trim();
  writeSync(1, `${line}\n`);
}
