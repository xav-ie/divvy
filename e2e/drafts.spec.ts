import type { Page } from "@playwright/test";
import { expect, hydrated, seedExpense, seedGroup, test } from "./fixtures.ts";

/** Reload a page whose form has unsaved changes, saying yes to the browser's leave prompt. */
async function reloadDirty(page: Page): Promise<void> {
  const prompt = page.waitForEvent("dialog");
  const reloaded = page.reload();
  const d = await prompt;
  expect(d.type()).toBe("beforeunload");
  await d.accept();
  await reloaded;
  await hydrated(page);
}

test("a half-filled expense survives a reload, and goes once saved", async ({
  as,
}) => {
  const [ana, ben] = await Promise.all([as("Ana"), as("Ben")]);
  const groupId = await seedGroup(ana, [ben]);
  const page = await ana.page();
  await page.goto(`/groups/${groupId}/expenses/new`);
  await hydrated(page);
  await page.getByLabel("Title").fill("Groceries");
  await page.getByLabel("Amount").fill("42.10");
  await page.getByLabel("Notes (optional)").fill("Market run");

  await reloadDirty(page);
  await expect(page.getByLabel("Title")).toHaveValue("Groceries");
  await expect(page.getByLabel("Amount")).toHaveValue("42.10");
  await expect(page.getByLabel("Notes (optional)")).toHaveValue("Market run");
  await expect(page.getByTestId("total")).toHaveText("$42.10");

  await page.getByRole("button", { name: "Save expense" }).click();
  await expect(page.getByRole("status")).toContainText("Added Groceries");
  await page.goto(`/groups/${groupId}/expenses/new`);
  await hydrated(page);
  await expect(page.getByLabel("Title")).toHaveValue("");
});

test("a restored draft says so and can start over", async ({ as }) => {
  const [ana, ben] = await Promise.all([as("Ana"), as("Ben")]);
  const groupId = await seedGroup(ana, [ben]);
  const id = await seedExpense(ana, groupId, "Lamp", 3000, ana, [ana, ben]);
  const page = await ana.page();
  await page.goto(`/expenses/${id}/edit`);
  await hydrated(page);
  await expect(page.getByText("Your unsaved changes are back.")).toHaveCount(0);
  await page.getByLabel("Title").fill("Floor lamp");
  await reloadDirty(page);
  await expect(page.getByLabel("Title")).toHaveValue("Floor lamp");
  await expect(page.getByText("Your unsaved changes are back.")).toBeVisible();

  // Start over puts the saved expense back and forgets the draft.
  await page.getByRole("button", { name: "Start over" }).click();
  await expect(page.getByLabel("Title")).toHaveValue("Lamp");
  await expect(page.getByText("Your unsaved changes are back.")).toHaveCount(0);
  await page.reload();
  await hydrated(page);
  await expect(page.getByLabel("Title")).toHaveValue("Lamp");
  await expect(page.getByText("Your unsaved changes are back.")).toHaveCount(0);
});

test("Discard forgets the draft", async ({ as }) => {
  const ana = await as("Ana");
  const groupId = await seedGroup(ana, []);
  const page = await ana.page();
  await page.goto(`/groups/${groupId}/expenses/new`);
  await hydrated(page);
  await page.getByLabel("Title").fill("Never mind");
  await page
    .getByRole("banner")
    .getByRole("link", { name: /Flat/ })
    .filter({ visible: true })
    .click();
  await page
    .getByRole("alertdialog", { name: "Leave without saving?" })
    .getByRole("button", { name: "Discard" })
    .click();
  await expect(page).toHaveURL(new RegExp(`/groups/${groupId}$`));
  await page.goto(`/groups/${groupId}/expenses/new`);
  await hydrated(page);
  await expect(page.getByLabel("Title")).toHaveValue("");
});

test("a payment and someone to add survive a reload", async ({ as }) => {
  const [ana, ben] = await Promise.all([as("Ana"), as("Ben")]);
  const groupId = await seedGroup(ana, [ben]);
  const page = await ana.page();

  await page.goto(`/settle?groupId=${groupId}`);
  await hydrated(page);
  await page.getByLabel("Amount").fill("12.50");
  await page.getByLabel("Note (optional)").fill("Cash");
  await reloadDirty(page);
  await expect(page.getByLabel("Amount")).toHaveValue("12.50");
  await expect(page.getByLabel("Note (optional)")).toHaveValue("Cash");

  // Add someone has no leave prompt; its draft comes back all the same.
  page.once("dialog", (d) => void d.accept());
  await page.goto(`/groups/${groupId}?tab=members`);
  await hydrated(page);
  const add = page.getByRole("form", { name: "Add someone" });
  await add.getByLabel("Name").fill("Cy");
  await page.reload();
  await hydrated(page);
  await expect(add.getByLabel("Name")).toHaveValue("Cy");
});
