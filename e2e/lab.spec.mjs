import { test, expect } from "@playwright/test";

test.describe("Diagnostics Lab teaching kit", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await page.waitForFunction(() => !!window.__diagnosticsLab);
  });

  test("loads lab branding and console", async ({ page }) => {
    await expect(page.locator("h1")).toHaveText("Diagnostics Lab");
    await expect(page.locator("#diagnostics-console")).toBeVisible();
    await expect(page.locator("#active-flag")).toHaveText("No active flags");
  });

  test("flags enemy_oob and clears after repair", async ({ page }) => {
    await page.click("#btn-spawn-oob");
    await expect(page.locator("#active-flag")).toContainText("enemy_oob", {
      timeout: 3000,
    });
    await page.click("#btn-attempt-repair");
    await expect(page.locator("#active-flag")).toHaveText("No active flags");

    const clean = await page.evaluate(() =>
      window.__diagnosticsLab.diagnostics.assertClean()
    );
    expect(clean.ok).toBe(true);
  });

  test("flags unreachable door and restores", async ({ page }) => {
    await page.click("#btn-break-door");
    await expect(page.locator("#active-flag")).toContainText("door_unreachable", {
      timeout: 3000,
    });
    await page.click("#btn-attempt-repair");
    await expect(page.locator("#active-flag")).toHaveText("No active flags");
  });

  test("export report downloads JSON", async ({ page }) => {
    await page.click("#btn-spawn-oob");
    await expect(page.locator("#active-flag")).toContainText("enemy_oob");

    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.click("#btn-export-report"),
    ]);
    const name = download.suggestedFilename();
    expect(name).toMatch(/^diag-report-.*\.json$/);
    const path = await download.path();
    expect(path).toBeTruthy();
  });

  test("assert clean and golden compare buttons", async ({ page }) => {
    await page.click("#btn-assert-clean");
    await expect(page.locator("#console-messages li").first()).toContainText(
      "assertClean: PASS"
    );

    await page.click("#btn-compare-golden");
    await expect(page.locator("#console-messages li").first()).toContainText(
      "golden compare: PASS"
    );
  });

  test("demo mode walks bugs and ends clean", async ({ page }) => {
    test.setTimeout(90_000);
    await page.click("#btn-demo");
    await expect(page.locator("#demo-caption")).toBeVisible();
    await expect(page.locator("#btn-stop-demo")).toBeEnabled();

    // Wait for lab complete caption
    await expect(page.locator("#demo-caption")).toContainText("Lab complete", {
      timeout: 45_000,
    });
    await expect(page.locator("#active-flag")).toHaveText("No active flags");

    const clean = await page.evaluate(() =>
      window.__diagnosticsLab.diagnostics.assertClean()
    );
    expect(clean.ok).toBe(true);
  });
});
