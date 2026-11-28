import { expect, hydrated, seedGroup, test } from "./fixtures.ts";

test("a failed save focuses the first bad field", async ({ as }) => {
  const [ana, ben] = await Promise.all([as("Ana"), as("Ben")]);
  const groupId = await seedGroup(ana, [ben]);
  const page = await ana.page();
  await page.goto(`/groups/${groupId}/expenses/new`);
  await hydrated(page);
  const save = page.getByRole("button", { name: "Save expense" });

  await save.click();
  await expect(page.getByLabel("Title")).toBeFocused();
  await expect(page.getByLabel("Title")).toHaveAttribute(
    "aria-invalid",
    "true",
  );

  await page.getByLabel("Title").fill("Rent");
  await save.click();
  await expect(page.getByLabel("Amount")).toBeFocused();

  // A split with nobody in it marks its chips, linked to the summary's list.
  await page.getByLabel("Amount").fill("30");
  const among = page.getByRole("group", { name: "Split among" });
  for (const name of ["You", "Ben"])
    await among.getByRole("button", { name, exact: true }).click();
  await save.click();
  await expect(among).toHaveAttribute("aria-invalid", "true");
  await expect(among.getByRole("button", { name: "You" })).toBeFocused();
  const list = await among.getAttribute("aria-describedby");
  await expect(page.locator(`#${list}`)).toContainText(
    "isn't split between anyone",
  );
});

test("record payment ties 'same person' to both people and focuses From", async ({
  as,
}) => {
  const [ana, ben] = await Promise.all([as("Ana"), as("Ben")]);
  const groupId = await seedGroup(ana, [ben]);
  const page = await ana.page();
  await page.goto(`/settle?groupId=${groupId}`);
  await hydrated(page);
  const from = page.getByLabel("From", { exact: true });
  // Exact: the "Back to Flat" link matches "To" too.
  const to = page.getByLabel("To", { exact: true });
  await to.selectOption({ label: "You" });
  await from.selectOption({ label: "You" });
  await page.getByLabel("Amount").fill("5");
  await page.getByRole("button", { name: "Record payment" }).click();
  await expect(from).toBeFocused();
  for (const select of [from, to]) {
    await expect(select).toHaveAttribute("aria-invalid", "true");
    const id = await select.getAttribute("aria-describedby");
    await expect(page.locator(`#${id}`)).toHaveText(
      "Pick two different people",
    );
  }
  // Drawn like every other error: led by the error icon.
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "Pick two different people" })
      .locator("svg"),
  ).toHaveCount(1);
});

test("a repeating bill without anyone in its split focuses the chips", async ({
  as,
}) => {
  const ana = await as("Ana");
  const groupId = await seedGroup(ana, []);
  const page = await ana.page();
  await page.goto(`/groups/${groupId}/recurring/new`);
  await hydrated(page);
  await page.getByLabel("Title").fill("Rent");
  await page.getByLabel("Usual amount").fill("100");
  const split = page.getByRole("group", { name: "Split equally among" });
  await split.getByRole("button", { name: "You" }).click();
  await page.getByRole("button", { name: "Save repeating bill" }).click();
  await expect(split).toHaveAttribute("aria-invalid", "true");
  await expect(split.getByRole("button", { name: "You" })).toBeFocused();
  const id = await split.getAttribute("aria-describedby");
  await expect(page.locator(`#${id}`)).toHaveText("Pick at least one person");
});

test("an empty group name is caught on the field, focused", async ({ as }) => {
  const ana = await as("Ana");
  const page = await ana.page();
  await page.goto("/groups");
  await hydrated(page);
  const form = page.getByRole("form", { name: "New group" });
  if (!(await form.isVisible()))
    await page.getByRole("button", { name: "New group" }).click();
  await form.getByRole("button", { name: "Create group" }).click();
  const name = form.getByLabel("Group name");
  await expect(name).toBeFocused();
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await expect(form.getByText("Give the group a name")).toBeVisible();
});
