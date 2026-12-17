import fs from 'node:fs'
import path from 'node:path'

/**
 * Save a full-page PNG.
 * `filepath` is the folder. The file is `${caseId}-${screenshotName}-<time>.png`.
 * Returns the full file path.
 */
export async function saveCaseScreenshot(page, caseId, screenshotName, filepath) {
  const dir = path.resolve(filepath)
  fs.mkdirSync(dir, { recursive: true })
  const fileName = `${caseId}-${screenshotName}-${Date.now()}.png`
  const fullPath = path.join(dir, fileName)
  await page.screenshot({ path: fullPath, fullPage: true })
  return fullPath
}
