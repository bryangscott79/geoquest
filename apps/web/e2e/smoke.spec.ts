import { test, expect, type Page } from "@playwright/test";

/** Phase 1 smoke: Radar → review extraction (human checkpoint) → qualify → quote → follow-up. Runs fully on mocks. */
async function login(page: Page, email = "emily@geoquest.example") {
  await page.goto("/login");
  const code = page.getByTestId("access-code");
  if (await code.count()) await code.fill(process.env.DEMO_ACCESS_CODE ?? "");
  await page.getByTestId(`login-${email}`).click();
  await page.waitForURL("**/radar");
}

test("radar → review → qualify → quote → follow-up", async ({ page }) => {
  await login(page);
  await expect(page.getByRole("heading", { name: "Opportunity Radar" })).toBeVisible();

  // 1. Open an AI extraction waiting for review
  await page.getByRole("link", { name: "Review extraction" }).first().click();
  await page.waitForURL(/\/projects\/.+tab=evidence/);
  const projectUrl = page.url().split("?")[0]!;
  await expect(page.getByText("Review AI extraction")).toBeVisible();
  // Evidence links back to PDF pages
  await expect(page.getByTestId("open-page").first()).toBeVisible();

  // 2. Human checkpoint: reject applications, accept everything else
  await page.getByTestId("applications-reject").click();
  await page.getByTestId("submit-review").click();
  await expect(page.getByText(/Review saved/)).toBeVisible();
  await expect(page.getByText("Review AI extraction")).toHaveCount(0);

  // 3. Qualify (deterministic state machine; guard-checked on the server)
  await page.goto(`${projectUrl}?tab=overview`);
  await page.getByTestId("stage-QUALIFIED").click();
  await expect(page.getByText("Moved to Qualified")).toBeVisible();
  await page.getByTestId("stage-PURSUING").click();
  await expect(page.getByText("Moved to Pursuing")).toBeVisible();

  // 4. Quoted is locked until a quote exists — record one
  await page.goto(`${projectUrl}?tab=quotes`);
  await page.getByTestId("add-quote").click();
  await page.getByLabel("Quote number").fill(`Q-E2E-${Date.now() % 100000}`);
  await page.getByLabel("Amount (USD)").fill("84500");
  await page.getByLabel("Area (sq ft)").fill("33800");
  await page.getByTestId("save-quote").click();
  await expect(page.getByText(/Quote recorded/)).toBeVisible();
  await page.reload();
  await expect(page.locator("[data-stage]").first()).toHaveAttribute("data-stage", "QUOTED");

  // 5. Salesforce write waits in the sync queue for a click
  await page.goto("/settings?tab=sync");
  await expect(page.getByTestId("sync-row").filter({ hasText: "logQuote" }).first()).toBeVisible();

  // 6. Follow-ups: a drafted email waits for a human Send
  await page.goto("/followups?who=all");
  await expect(page.getByTestId("followup-item").first()).toBeVisible();
  const customer = page.getByTestId("followup-item").filter({ has: page.getByLabel("Customer email") }).first();
  await customer.click();
  const send = page.getByTestId("send-followup");
  await expect(send).toBeVisible();
  const to = page.locator("#fu-to");
  if (!(await to.inputValue())) await to.fill("estimator@example.com");
  await send.click();
  await expect(page.getByText("Sent", { exact: true }).first()).toBeVisible();
});

test("design system renders with contrast table", async ({ page }) => {
  await login(page, "admin@gofightwin.example");
  await page.goto("/design");
  await expect(page.getByRole("heading", { name: "Living style guide" })).toBeVisible();
  await expect(page.getByText("Contrast (WCAG 2.2 AA)")).toBeVisible();
  await expect(page.locator("td", { hasText: "✗" })).toHaveCount(0);
});
