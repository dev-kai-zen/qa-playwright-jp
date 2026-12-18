import { expect } from "@playwright/test";
import { baseUrl, loadQaEnv } from "./env.js";
import { logCheckpoint } from "./log-checkpoint.js";

loadQaEnv();

/**
 * Open the app login page. Continue with Google leaves this tab and comes back
 * through whichever Google page is still required: the account chooser,
 * the consent screen, or neither when that Google account is already
 * signed in. Lands on app home with the dashboard visible. If the dashboard
 * is already open, return.
 *
 * @param {import('playwright').Page} page
 */
export async function signInWithGoogleV2(page) {
  const home = baseUrl();
  const appOrigin = new URL(home).origin;

  const onApp = (url) => url.origin === appOrigin;
  const onGoogle = (url) => url.hostname === "accounts.google.com";
  const landedHome = (url) =>
    onApp(url) && (url.pathname === "/" || /signed_in/.test(url.search));

  await page.goto(`${home}/login`, { waitUntil: "domcontentloaded" });

  const dashboard = page.getByRole("heading", { name: "Dashboard" });
  const googleButton = page.getByRole("button", {
    name: "Google G Continue with Google",
  });

  const loginScreen = await Promise.race([
    dashboard
      .waitFor({ state: "visible", timeout: 30_000 })
      .then(() => "dashboard"),
    googleButton
      .waitFor({ state: "visible", timeout: 30_000 })
      .then(() => "google"),
  ]).catch(() => null);

  if (
    loginScreen === "dashboard" ||
    landedHome(new URL(page.url()))
  ) {
    await expect(dashboard).toBeVisible();
    logCheckpoint("Already signed in. Skipping Google sign in.");
    return;
  }

  if (loginScreen !== "google") {
    throw new Error(
      "Login page did not show Dashboard or Continue with Google within 30s.",
    );
  }

  const email = process.env.QA_GOOGLE_EMAIL?.trim();
  if (!email) {
    console.log("Missing QA_GOOGLE_EMAIL");
    throw new Error("Missing QA_GOOGLE_EMAIL");
  }

  logCheckpoint("Not signed in. Starting Google sign in.");

  const leftLogin = page.waitForURL((url) => onGoogle(url) || landedHome(url), {
    timeout: 60_000,
  });
  await googleButton.click();
  await leftLogin;

  if (landedHome(new URL(page.url()))) {
    await expect(dashboard).toBeVisible();
    return;
  }

  if (/accountchooser/.test(page.url())) {
    await page.getByRole("link").filter({ hasText: email }).first().click();
    await page.waitForURL(
      (url) => /\/signin\/oauth/.test(url.pathname) || landedHome(url),
      { timeout: 60_000 },
    );
  }

  if (landedHome(new URL(page.url()))) {
    await expect(dashboard).toBeVisible();
    return;
  }

  if (
    /accounts\.google\.com/.test(page.url()) &&
    /\/signin\/oauth/.test(new URL(page.url()).pathname)
  ) {
    const continueBtn = page.getByRole("button", {
      name: "Continue",
      exact: true,
    });
    await continueBtn.waitFor({ state: "visible", timeout: 30_000 });
    await continueBtn.click();
  }

  await page.waitForURL(landedHome, { timeout: 60_000 });
  await expect(dashboard).toBeVisible();
}
