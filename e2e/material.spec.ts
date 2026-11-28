import { expect, seedExpense, seedGroup, test } from "./fixtures.ts";

test("colors come from the generated Material 3 roles, light and dark", async ({
  as,
}) => {
  const ana = await as("Ana");
  const page = await ana.page();
  await page.goto("/");
  const role = (name: string) =>
    page.evaluate(
      (n) =>
        getComputedStyle(document.documentElement).getPropertyValue(n).trim(),
      name,
    );
  for (const [scheme, surface, primary] of [
    ["light", "rgb(246, 250, 247)", "#256a59"],
    ["dark", "rgb(10, 15, 13)", "#9ed1c0"],
  ] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await expect(page.locator("body")).toHaveCSS("background-color", surface);
    expect(await role("--accent")).toBe(primary);
  }
});

test("buttons are pills with a state layer; FAB, row and confirm styles", async ({
  as,
}) => {
  const [ana, ben] = await Promise.all([as("Ana"), as("Ben")]);
  const groupId = await seedGroup(ana, [ben]);
  const id = await seedExpense(ana, groupId, "Lamp", 4000, ana, [ana, ben]);
  const page = await ana.page();

  await page.goto(`/groups/${groupId}`);
  const settle = page
    .getByRole("region", { name: "Expenses" })
    .getByRole("link", { name: "Settle up", exact: true });
  await expect(settle).toHaveClass(/\bbtn-secondary\b/);
  await expect(settle).toHaveCSS("border-top-left-radius", "9999px");
  const layer = (el: Element) => {
    const s = getComputedStyle(el, "::before");
    return { content: s.content, opacity: s.opacity };
  };
  expect(await settle.evaluate(layer)).toEqual({ content: '""', opacity: "0" });
  await settle.hover();
  await expect
    .poll(async () => (await settle.evaluate(layer)).opacity)
    .toBe("0.08");

  const fab = page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Add expense" });
  await expect(fab).toHaveCSS("border-top-left-radius", "16px");
  await expect(fab).not.toHaveCSS("box-shadow", "none");
  await expect(fab).toHaveCSS("min-height", "56px");

  // Settle up beside a balance row is tonal.
  await page.goto(`/groups/${groupId}?tab=balances`);
  await expect(
    page.getByRole("link", { name: "Settle up: Ben owes you $20.00" }),
  ).toHaveClass(/\bbtn-tonal\b/);

  // Delete is outlined error; its confirm step is filled error.
  await page.goto(`/expenses/${id}`);
  const del = page.getByRole("button", { name: "Delete expense" });
  await expect(del).toHaveClass(/\bbtn-danger\b/);
  await del.click();
  await expect(
    page
      .getByRole("group", { name: /Delete "Lamp"/ })
      .getByRole("button", { name: "Delete expense" }),
  ).toHaveClass(/\bbtn-danger-filled\b/);
});
