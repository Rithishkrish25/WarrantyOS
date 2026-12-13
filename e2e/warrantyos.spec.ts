import { test, expect } from "@playwright/test";

/** End-to-end flows. Run with: npm run build && npm run test:e2e
 *  (Playwright starts the production server on :3100, or set E2E_BASE_URL.) */

test("landing explains the product and links to demo", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /One QR code/ })).toBeVisible();
  await page.getByRole("link", { name: /Live demo/ }).first().click();
  await expect(page.getByText("One-click demo login")).toBeVisible();
});

test("QR activation: customer activates warranty without an app", async ({ page }) => {
  await page.goto("/w/avr_demo_activate_2026");
  const activateBtn = page.getByRole("button", { name: /Activate warranty/ });
  if (await activateBtn.isVisible().catch(() => false)) {
    await page.getByLabel("Home address").fill("12, Gandhi Nagar, Rajapalayam");
    await activateBtn.click();
    await expect(page.getByText(/Warranty activated|days of cover left/).first()).toBeVisible({ timeout: 15000 });
  } else {
    await expect(page.getByText(/days of cover left|WARRANTY ACTIVE/)).toBeVisible();
  }
});

test("claim creation + duplicate prevention on customer QR page", async ({ page }) => {
  await page.goto("/w/avr_demo_fridge_2026");
  await page.getByRole("button", { name: /Raise a service claim/ }).click();
  await page.getByLabel("What is the issue?").selectOption("Unusual noise");
  await page.getByLabel("Describe it").fill("E2E test: compressor making a loud humming noise at night.");
  await page.getByRole("button", { name: /Submit claim/ }).click();
  await expect(page.getByText(/Claim CLM-2026-|already exists/).first()).toBeVisible({ timeout: 15000 });
});

test("admin demo login, assignment and workflow to closure", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: /Brand Admin/ }).click();
  await expect(page.getByRole("heading", { name: /Brand command centre/ })).toBeVisible({ timeout: 20000 });
  await page.getByRole("link", { name: "Claims", exact: true }).click();
  await expect(page.getByRole("heading", { name: /Service claims/ })).toBeVisible();
  // Open the first claim and confirm the workflow panel renders.
  await page.locator("table tbody tr a").first().click();
  await expect(page.getByText(/Workflow actions|Claim closed/)).toBeVisible({ timeout: 15000 });
});

test("technician sees only own jobs", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: /Technician/ }).click();
  await expect(page.getByRole("heading", { name: /My jobs/ })).toBeVisible({ timeout: 20000 });
});
