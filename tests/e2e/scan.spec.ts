import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

async function startScan(page: Page, address: string) {
  await page.goto("/");
  await page.getByLabel("Public GitHub repository").fill(address);
  await page.getByRole("button", { name: "Scan", exact: true }).click();
}

/** Nothing may stick out sideways on any screen size. */
async function expectNoSidewaysScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
}

test("scans a repository, shows the report and exports it", async ({ page }) => {
  const bodies: Promise<string>[] = [];
  page.on("response", (response) => {
    if (response.url().includes("/api/scan")) bodies.push(response.text().catch(() => ""));
  });
  await startScan(page, "https://github.com/fixture-labs/weekend-tool");

  await expect(page).toHaveURL("/report/fixture-labs/weekend-tool");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("fixture-labs/weekend-tool");
  await expect(page.getByRole("img", { name: /Health score \d+ out of 100/ })).toBeVisible();
  await expect(page.getByText("Prototype pollution in photo-dates (high).")).toBeVisible();
  await expect(page.getByRole("heading", { name: /Recommendations/ })).toBeVisible();
  await page.getByRole("button", { name: "The licence could not be identified" }).click();
  await expect(page.getByText("Use the unchanged text of a standard licence.", { exact: false })).toBeVisible();
  await expect(page.getByRole("link", { name: "LICENSE" }).first()).toHaveAttribute("href", /^https:\/\/github\.com\/fixture-labs\/weekend-tool\/blob\/[\da-f]{40}\/LICENSE$/);
  await expectNoSidewaysScroll(page);

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export Markdown" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("repopilot-fixture-labs-weekend-tool.md");
  const text = await readFile(await file.path(), "utf8");
  expect(text).toMatch(/\*\*Health score: \d+ \/ 100\*\*/);
  expect(text).toContain("photo-dates 1.4.0 has 1 known advisory");

  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("fixture-labs/weekend-tool");

  expect((await Promise.all(bodies)).join("")).not.toContain("e2e-secret-token");
  await page.getByRole("link", { name: "Scan another repository" }).click();
  await expect(page).toHaveURL("/");
});

test("shows real stages while the server works", async ({ page }) => {
  // Holds the answer back, and shows that the page claims nothing before the server does.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/scan", async (route) => {
    await held;
    await route.continue();
  });
  await startScan(page, "fixture-labs/tidy-parser");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Scanning fixture-labs/tidy-parser");
  await expect(page.getByText("Waiting")).toHaveCount(7);
  release();
  await expect(page).toHaveURL("/report/fixture-labs/tidy-parser");
});

test("scans a branch whose name has a slash", async ({ page }) => {
  await startScan(page, "https://github.com/fixture-labs/tidy-parser/tree/feature/streaming");
  await expect(page).toHaveURL("/report/fixture-labs/tidy-parser?ref=feature%2Fstreaming");
  await expect(page.getByText(/^feature\/streaming at/)).toBeVisible();
});

test("explains invalid addresses without leaving the page", async ({ page }) => {
  await startScan(page, "https://gitlab.com/owner/repo");
  await expect(page.getByText("Only repositories on github.com can be scanned.")).toBeVisible();
  await expect(page).toHaveURL("/");
});

for (const [name, repo, title] of [["missing", "not-there", "Repository not found"], ["private", "secret-plans", "Repository not found"], ["empty", "nothing-yet", "Nothing to scan yet"]] as const) {
  test(`explains a ${name} repository`, async ({ page }) => {
    await startScan(page, `fixture-labs/${repo}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(page.getByText("Failed")).toBeVisible();
    await expect(page.getByText("Not started")).toHaveCount(6);
    await expectNoSidewaysScroll(page);
  });
}

test("a report address opened directly starts a scan", async ({ page }) => {
  await page.goto("/report/fixture-labs/old-scripts");
  await expect(page.getByText("The repository is archived")).toBeVisible();
  await expect(page).toHaveURL("/report/fixture-labs/old-scripts");
});

test("the example is labelled as one, and pages fit the screen", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (message) => { if (message.type() === "error") problems.push(message.text()); });
  await page.goto("/");
  await expect(page.getByText("the repository is invented for our tests", { exact: false })).toBeVisible();
  await expectNoSidewaysScroll(page);
  await page.getByRole("link", { name: "About" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("About RepoPilot");
  await expectNoSidewaysScroll(page);
  expect(problems).toEqual([]);
});

test("addresses that name no repository are not found", async ({ page }) => {
  expect((await page.goto("/scan/-bad-/x"))?.status()).toBe(404);
});
