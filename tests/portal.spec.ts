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

test("administrators and supervisors receive document expiry reminders", async ({ page }) => {
  await page.goto("/?view=notifications");
  const permit = page.getByRole("button", { name: /Work permit expiring.*Raj Kumar/ });
  await expect(permit).toBeVisible();
  await permit.click();
  await expect(page.getByRole("heading", { name: "Raj Kumar" })).toBeVisible();
  await switchRole(page, "supervisor");
  await page.getByRole("navigation", { name: "Workspace navigation" }).getByRole("button", { name: /^Notifications/ }).click();
  await expect(page.getByRole("button", { name: /Work permit expiring.*Raj Kumar/ })).toBeVisible();
  await expect(page.getByText("DEMO-0003")).toHaveCount(0);
});

test("a worker completes a roster duty and the client sees progress immediately", async ({ page }) => {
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
  await page.getByRole("heading", { name: "Morning lobby inspection" }).locator("..").getByRole("button", { name: "Start job" }).click();
  await page.getByRole("button", { name: "Use sample photo" }).click();
  await page.getByRole("button", { name: "Begin cleaning" }).click();
  await page.getByRole("button", { name: "Use sample photo" }).click();
  await page.getByRole("button", { name: "Send and finish" }).click();
  await expect(page.getByRole("heading", { name: "Job done!" })).toBeVisible();

  await switchRole(page, "admin");
  await page.getByRole("button", { name: "Cleaning tasks", exact: true }).click();
  await page.getByRole("button", { name: /Morning lobby inspection.*Completed/ }).click();
  await expect(page.getByRole("img", { name: "Before evidence" })).toBeVisible();
  await page.getByRole("button", { name: "Acknowledge evidence" }).click();
  await expect(page.getByText("Acknowledged", { exact: true })).toBeVisible();

  await switchRole(page, "client");
  await page.getByRole("button", { name: "Cleaning tasks", exact: true }).click();
  await page.getByRole("button", { name: /Morning lobby inspection.*Completed/ }).click();
  await expect(page.getByRole("img", { name: "After evidence" })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Morning lobby inspection" })).toBeVisible();
});

test("mobile worker controls fit and use direct camera with browser-provided frames", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.context().grantPermissions(["camera"]);
  await page.goto("/");
  await switchRole(page, "worker");
  await expect(page.getByRole("navigation", { name: "Worker navigation" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Next job" })).toBeVisible();
  await page.getByRole("button", { name: "Start job" }).first().click();
  await expect(page.getByRole("button", { name: "Begin cleaning" })).toHaveCount(0);
  const camera = page.getByRole("button", { name: "Take before photo" });
  expect((await camera.boundingBox())!.height).toBeGreaterThanOrEqual(60);
  await camera.click();
  await expect(page.getByLabel("Camera preview")).toBeVisible();
  await page.waitForFunction(() => !!document.querySelector("video")?.videoWidth);
  await page.getByRole("button", { name: "Take photo" }).click();
  await expect(page.getByRole("img", { name: "Captured evidence preview" })).toBeVisible();
  await page.getByRole("button", { name: "Begin cleaning" }).click();
  await expect(page.getByRole("heading", { name: "After photo" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "After photo" })).toBeVisible();
  await page.getByText("Before photo saved", { exact: true }).click();
  await expect(page.getByRole("img", { name: "Before evidence" })).toBeVisible();
  await page.getByRole("button", { name: "Use sample photo" }).click();
  await expect(page.getByRole("button", { name: "Send and finish" })).toBeEnabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.getByRole("button", { name: "Send and finish" }).click();
  await expect(page.getByRole("heading", { name: "Job done!" })).toBeVisible();
  await page.getByText("Job photos", { exact: true }).click();
  await expect(page.getByRole("img", { name: "Before evidence" })).toBeVisible();
  await expect.poll(() => page.getByRole("img", { name: "Before evidence" }).evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Next job" }).click();
  await expect(page.getByRole("heading", { name: "Before photo" })).toBeVisible();
});

test("a corrective task resolves a client complaint across the three portals", async ({ page }) => {
  await page.context().grantPermissions(["microphone"]);
  await page.goto("/");
  await switchRole(page, "client");
  await page.getByRole("button", { name: "Report an issue" }).click();
  const form = page.getByRole("dialog");
  await form.getByRole("combobox", { name: "Property", exact: true }).selectOption("property-1");
  await form.getByRole("combobox", { name: "Cleaning area" }).selectOption("area-1-1");
  await form.getByRole("combobox", { name: "Complaint category" }).selectOption("Area not cleaned");
  await form.getByRole("button", { name: "Record voice note" }).click();
  const stop = form.getByRole("button", { name: "Stop recording" });
  await expect(stop).toBeVisible();
  await form.getByRole("textbox", { name: "Describe the issue" }).fill("The lobby entrance still needs attention.");
  await stop.click();
  await expect(form.getByLabel("Preview voice note")).toBeVisible();
  await form.getByRole("button", { name: "Submit complaint" }).click();
  await expect(form).toBeHidden();
  await expect(page.getByRole("button", { name: /Area not cleaned.*Open/ })).toBeVisible();
  await switchRole(page, "admin");
  await page.getByRole("navigation", { name: "Workspace navigation" }).getByRole("button", { name: "Complaints" }).click();
  await page.getByRole("button", { name: /Area not cleaned.*Open/ }).click();
  await expect(page.getByText("Assigned worker: Amir Hakim")).toBeVisible();
  await expect(page.getByLabel("Client voice note")).toBeVisible();
  await page.getByRole("button", { name: "Record voice note" }).click();
  await expect(page.getByRole("button", { name: "Stop recording" })).toBeVisible();
  await page.getByRole("textbox", { name: "Corrective instructions" }).fill("Clean the lobby entrance.");
  await page.getByRole("button", { name: "Stop recording" }).click();
  await expect(page.getByLabel("Preview voice note")).toBeVisible();
  await page.getByRole("button", { name: "Assign corrective task" }).click();
  await expect(page.getByRole("heading", { name: "Assign corrective cleaning" })).toBeHidden();
  await switchRole(page, "worker");
  await page.getByRole("heading", { name: "Corrective cleaning · Area not cleaned" }).locator("..").getByRole("button", { name: "Start job" }).click();
  const clientVoice = page.getByLabel("Client voice note");
  const staffVoice = page.getByLabel("Staff voice note");
  await expect(clientVoice).toBeVisible();
  await expect(staffVoice).toBeVisible();
  const audioPath = (await staffVoice.getAttribute("src"))!;
  const range = await page.request.get(audioPath, { headers: { Range: "bytes=0-3" } });
  expect(range.status()).toBe(206);
  expect((await range.body()).byteLength).toBe(4);
  await staffVoice.evaluate((player: HTMLAudioElement) => { player.preload = "metadata"; player.load(); });
  await expect.poll(() => staffVoice.evaluate((player: HTMLAudioElement) => player.readyState)).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Use sample photo" }).click();
  await page.getByRole("button", { name: "Begin cleaning" }).click();
  await page.getByRole("button", { name: "Use sample photo" }).click();
  await page.getByRole("button", { name: "Send and finish" }).click();
  await expect(page.getByRole("heading", { name: "Job done!" })).toBeVisible();
  await switchRole(page, "supervisor");
  await page.getByRole("navigation", { name: "Workspace navigation" }).getByRole("button", { name: "Complaints" }).click();
  await page.getByRole("button", { name: /Area not cleaned.*Awaiting Verification/ }).click();
  await page.locator('select[name="status"]').selectOption("Resolved");
  await page.getByRole("button", { name: "Save investigation" }).click();
  await expect(page.getByText("Resolved", { exact: true }).first()).toBeVisible();
  await switchRole(page, "client");
  await page.getByRole("navigation", { name: "Workspace navigation" }).getByRole("button", { name: "Complaints" }).click();
  await expect(page.getByRole("button", { name: /Area not cleaned.*Resolved/ })).toBeVisible();
  expect((await page.request.get(audioPath)).status()).toBe(404);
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
  expect(state.properties.every((p: { contractId: string }) => p.contractId === "contract-1")).toBe(true);
  expect(state.employees).toEqual([]);
  expect((await page.request.post("/api/operations/read", { headers: { Origin: "https://example.com" }, data: {} })).status()).toBe(403);
});
