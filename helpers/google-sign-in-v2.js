import { expect } from "@playwright/test";
import { baseUrl, loadQaEnv } from "./env.js";

loadQaEnv();

/**
 * Open the app. Continue with Google leaves this tab and comes back
 * through whichever Google page is still required: the account chooser,
 * the consent screen, or neither when that Google account is already
 * signed in. Then /login?signed_in=1 and the app home. If the dashboard
 * is already open, return.
 *
 * @param {import('playwright').Page} page
 */
export async function signInWithGoogleV2(page) {
  const home = baseUrl();
  const appOrigin = new URL(home).origin;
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

  const onApp = (url) => url.origin === appOrigin;
  const onGoogle = (url) => url.hostname === "accounts.google.com";

  const leftLogin = page.waitForURL((url) => onGoogle(url) || onApp(url), {
    timeout: 60_000,
  });
  await page
    .getByRole("button", { name: "Google G Continue with Google" })
    .click();
  await leftLogin;

  if (/accountchooser/.test(page.url())) {
    await page.getByRole("link", { name: email }).click();
    await page.waitForURL((url) => /\/signin\/oauth/.test(url.pathname) || onApp(url), {
      timeout: 60_000,
    });
  }

  if (/accounts\.google\.com/.test(page.url()) && /\/signin\/oauth/.test(page.url())) {
    await page.getByRole("button", { name: "Continue", exact: true }).click();
  }

  await page.waitForURL(
    (url) => onApp(url) && url.pathname === "/",
    { timeout: 60_000 },
  );
  await expect(dashboard).toBeVisible();
}
