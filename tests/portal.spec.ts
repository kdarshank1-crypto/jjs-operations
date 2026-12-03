import { expect, test, type Page } from "@playwright/test";

const base = "http://127.0.0.1:3100";
function switchRole(page: Page, role: string) {
  return page.getByRole("combobox", { name: "Switch demo role" }).selectOption(role);
}
const write = (page: Page, endpoint: string, data: unknown) => page.request.post("/api/operations/" + endpoint, { headers: { Origin: base }, data });

test.beforeEach(async ({ page }) => {
  expect((await write(page, "session", { role: "admin" })).status()).toBe(200);
  expect((await write(page, "reset", {})).status()).toBe(200);
});

test("create a roster, submit evidence as worker, approve it and view client evidence", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Operations overview" })).toBeVisible();
  await page.getByRole("button", { name: "New schedule" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Duty name").fill("Morning lobby inspection");
  await dialog.getByRole("combobox", { name: "Property", exact: true }).selectOption("property-1");
  await dialog.getByRole("combobox", { name: "Cleaning area", exact: true }).selectOption("area-1-1");
  await dialog.getByRole("combobox", { name: "Assigned worker", exact: true }).selectOption("worker-01");
  const timestamp = await page.request.get("/api/operations/state").then(r => r.json()).then(d => d.now);
  const weekday = new Date(timestamp).toLocaleDateString("en-US", { weekday: "short", timeZone: "Asia/Kuala_Lumpur" });
  const dayOfWeek = dialog.getByLabel(weekday, { exact: true });
  if (!await dayOfWeek.isChecked()) await dayOfWeek.check();
  await dialog.getByLabel("Start", { exact: true }).fill("11:10");
  await dialog.getByLabel("Deadline", { exact: true }).fill("11:50");
  await dialog.getByRole("button", { name: "Create schedule" }).click();
  await expect(dialog).toBeHidden();
  await switchRole(page, "worker");
  await page.getByRole("heading", { name: "Morning lobby inspection" }).locator("..").getByRole("button", { name: "Open cleaning duty" }).click();
  await page.getByRole("button", { name: "Use sample photo" }).click();
  await page.getByRole("button", { name: "Begin cleaning" }).click();
  await page.getByRole("button", { name: "Use sample photo" }).click();
  await page.getByRole("button", { name: "Submit for review" }).click();
  await expect(page.getByRole("heading", { name: "Cleaning evidence" })).toBeVisible();

  await switchRole(page, "admin");
  await page.getByRole("button", { name: /^Approvals/ }).click();
  await page.getByRole("button", { name: /Morning lobby inspection/ }).click();
  await expect(page.getByRole("img", { name: "Before evidence" })).toBeVisible();
  await page.getByRole("button", { name: "Approve submission" }).click();
  await expect(page.getByRole("heading", { name: "Review submission" })).toBeHidden();

  await switchRole(page, "client");
  await page.getByRole("button", { name: "Cleaning tasks", exact: true }).click();
  await page.getByRole("button", { name: /Morning lobby inspection.*Verified/ }).click();
  await expect(page.getByRole("img", { name: "Before evidence" })).toBeVisible();
  await expect(page.getByRole("img", { name: "After evidence" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Morning lobby inspection" })).toBeVisible();
});

test("mobile worker controls fit and use direct camera with browser-provided frames", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.context().grantPermissions(["camera"]);
  await page.goto("/");
  await switchRole(page, "worker");
  await expect(page.getByRole("navigation", { name: "Worker navigation" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Your cleaning duties" })).toBeVisible();
  await page.getByRole("button", { name: "Open cleaning duty" }).first().click();
  await expect(page.getByRole("button", { name: "Begin cleaning" })).toBeDisabled();
  await page.getByRole("button", { name: "Capture before photo" }).click();
  await expect(page.getByLabel("Camera preview")).toBeVisible();
  await page.waitForFunction(() => !!document.querySelector("video")?.videoWidth);
  await page.getByRole("button", { name: "Take photo" }).click();
  await expect(page.getByRole("img", { name: "Captured evidence preview" })).toBeVisible();
  await page.getByRole("button", { name: "Begin cleaning" }).click();
  await expect(page.getByRole("img", { name: "Before evidence" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("img", { name: "Before evidence" })).toBeVisible();
  await page.getByRole("button", { name: "Use sample photo" }).click();
  await expect(page.getByRole("button", { name: "Submit for review" })).toBeEnabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByRole("button", { name: "Submit for review" }).click();
  await expect(page.getByRole("img", { name: "Before evidence" })).toBeVisible();
  await expect.poll(() => page.getByRole("img", { name: "Before evidence" }).evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
});

test("a corrective task resolves a client complaint across the three portals", async ({ page }) => {
  await page.goto("/");
  await switchRole(page, "client");
  await page.getByRole("button", { name: "Report an issue" }).click();
  const form = page.getByRole("dialog");
  await form.getByRole("combobox", { name: "Property", exact: true }).selectOption("property-1");
  await form.getByRole("combobox", { name: "Cleaning area" }).selectOption("area-1-1");
  await form.getByRole("combobox", { name: "Complaint category" }).selectOption("Area not cleaned");
  await form.getByRole("textbox", { name: "Describe the issue" }).fill("The lobby entrance still needs attention.");
  await form.getByRole("button", { name: "Submit complaint" }).click();
  await expect(form).toBeHidden();
  await expect(page.getByRole("button", { name: /Area not cleaned.*Open/ })).toBeVisible();
  await switchRole(page, "admin");
  await page.getByRole("navigation", { name: "Workspace navigation" }).getByRole("button", { name: "Complaints" }).click();
  await page.getByRole("button", { name: /Area not cleaned.*Open/ }).click();
  await expect(page.getByText("Assigned worker: Amir Hakim")).toBeVisible();
  await page.getByRole("button", { name: "Assign corrective task" }).click();
  await expect(page.getByRole("heading", { name: "Assign corrective cleaning" })).toBeHidden();
  await switchRole(page, "worker");
  await page.getByRole("heading", { name: "Corrective cleaning · Area not cleaned" }).locator("..").getByRole("button", { name: "Open cleaning duty" }).click();
  await page.getByRole("button", { name: "Use sample photo" }).click();
  await page.getByRole("button", { name: "Begin cleaning" }).click();
  await page.getByRole("button", { name: "Use sample photo" }).click();
  await page.getByRole("button", { name: "Submit for review" }).click();
  await expect(page.getByRole("img", { name: "After evidence" })).toBeVisible();
  await switchRole(page, "admin");
  await page.getByRole("button", { name: /^Approvals/ }).click();
  await page.getByRole("button", { name: /Corrective cleaning · Area not cleaned/ }).click();
  await page.getByRole("button", { name: "Approve submission" }).click();
  await expect(page.getByRole("heading", { name: "Review submission" })).toBeHidden();
  await switchRole(page, "client");
  await page.getByRole("navigation", { name: "Workspace navigation" }).getByRole("button", { name: "Complaints" }).click();
  await expect(page.getByRole("button", { name: /Area not cleaned.*Resolved/ })).toBeVisible();
});

test("admin simulates expiry and the client retains the verified task", async ({ page }) => {
  await page.goto("/?view=settings");
  await page.getByRole("button", { name: "Simulate photo cleanup" }).click();
  await expect(page.getByText("1 expired · 0 held")).toBeVisible();
  await switchRole(page, "client");
  await page.goto("/?view=task&id=task-archive");
  await expect(page.getByRole("heading", { name: "Main lobby cleaning", exact: true })).toBeVisible();
  await expect(page.getByText("Photographic evidence has expired according to the company's retention policy.")).toHaveCount(2);
});

test("direct requests enforce role isolation and evidence ownership", async ({ page }) => {
  const pending = await page.request.get("/api/operations/state").then(r => r.json());
  const rejectedEvidence = pending.submissions.find((s: { taskId: string }) => s.taskId === "task-7").photos[0].id;
  expect((await write(page, "session", { role: "worker" })).status()).toBe(200);
  expect((await write(page, "start", { taskId: "task-2" })).status()).toBe(404);
  expect((await write(page, "settings", { holdComplaints: false, reminder: 10 })).status()).toBe(403);
  expect((await write(page, "session", { role: "client" })).status()).toBe(200);
  expect((await page.request.get("/api/operations/photo/" + rejectedEvidence)).status()).toBe(404);
  expect((await write(page, "complaint", { areaId: "area-3-1", category: "Area not cleaned", description: "Other client" })).status()).toBe(404);
  const state = await page.request.get("/api/operations/state").then(r => r.json());
  expect(state.properties.map((p: { id: string }) => p.id)).toEqual(["property-1", "property-2"]);
  expect(state.employees).toEqual([]);
  expect((await page.request.post("/api/operations/read", { headers: { Origin: "https://example.com" }, data: {} })).status()).toBe(403);
});
