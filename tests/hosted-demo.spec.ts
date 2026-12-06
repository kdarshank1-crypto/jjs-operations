import { expect, test } from "@playwright/test";

test("hosted demo preserves a completed task across portals and isolates browsers", async ({ page, browser, baseURL }) => {
  const apiRequests: string[] = [];
  page.on("request", request => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith("/api/")) apiRequests.push(path);
  });
  await page.goto("/");
  await expect(page.getByText("No account needed. Your changes stay in this browser.")).toBeVisible();
  await page.getByRole("button", { name: "Explore Worker Portal" }).click();
  await expect(page.getByRole("heading", { name: "Next job" })).toBeVisible();
  await page.goto("/?view=task&id=task-5");
  await page.getByRole("button", { name: "Use sample photo" }).click();
  await page.getByRole("button", { name: "Begin cleaning" }).click();
  await expect(page.getByRole("heading", { name: "After photo" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "After photo" })).toBeVisible();
  await page.getByRole("button", { name: "Use sample photo" }).click();
  await page.getByRole("button", { name: "Send and finish" }).click();
  await expect(page.getByRole("heading", { name: "Job done!" })).toBeVisible();

  const role = page.getByRole("combobox", { name: "Switch demo role" });
  await role.selectOption("supervisor");
  await expect(page.getByRole("heading", { name: "Supervisor overview" })).toBeVisible();
  await page.goto("/?view=task&id=task-5");
  await expect(page.getByRole("button", { name: "Flag a cleaning issue" })).toBeVisible();
  await expect(page.getByRole("img", { name: "After evidence" })).toBeVisible();
  await role.selectOption("client");
  await expect(page.getByRole("heading", { name: "Cleaning overview" })).toBeVisible();
  await page.goto("/?view=task&id=task-5");
  await expect(page.getByText("Completed", { exact: true })).toBeVisible();
  expect(apiRequests).toEqual([]);

  const fresh = await browser.newContext({ baseURL });
  try {
    const guest = await fresh.newPage();
    await guest.goto("/");
    await guest.getByRole("button", { name: "Explore Client Portal" }).click();
    await expect(guest.getByRole("heading", { name: "Cleaning overview" })).toBeVisible();
    await guest.goto("/?view=task&id=task-5");
    await expect(guest.getByRole("heading", { name: "Main Lobby cleaning" })).toBeVisible();
    await expect(guest.getByRole("img", { name: "After evidence" })).toHaveCount(0);
  } finally {
    await fresh.close();
  }
});
