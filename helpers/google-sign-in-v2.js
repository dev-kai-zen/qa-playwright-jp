import { expect } from "@playwright/test";
import { baseUrl, loadQaEnv } from "./env.js";

loadQaEnv();

/**
 * Open the app. Continue with Google leaves this tab and comes back:
 * Google account chooser, the QA_GOOGLE_EMAIL account, Google consent,
 * /login?signed_in=1, then the app home. If the dashboard is already
 * open, return.
 *
 * @param {import('playwright').Page} page
 */
export async function signInWithGoogleV2(page) {
  const home = baseUrl();
  await page.goto(`${home}/login`);

  const dashboard = page.getByRole("heading", {
    name: "Legal Management Dashboard",
  });
  const alreadyIn = await dashboard
    .waitFor({ state: "visible", timeout: 8_000 })
    .then(() => true)
    .catch(() => false);
  if (alreadyIn) return;

  const email = process.env.QA_GOOGLE_EMAIL?.trim();
  if (!email) {
    console.log("Missing QA_GOOGLE_EMAIL");
    throw new Error("Missing QA_GOOGLE_EMAIL");
  }

  await page
    .getByRole("button", { name: "Google G Continue with Google" })
    .click();
  await page.waitForURL(/accounts\.google\.com\/.*accountchooser/, {
    timeout: 60_000,
  });

  await page.getByRole("link", { name: email }).click();
  await page.waitForURL(/accounts\.google\.com\/signin\/oauth/, {
    timeout: 60_000,
  });

  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.waitForURL(/\/login\?signed_in=1/, { timeout: 60_000 });
  await page.waitForURL(
    (url) => url.origin === new URL(home).origin && url.pathname === "/",
    { timeout: 60_000 },
  );
  await expect(dashboard).toBeVisible();
}
