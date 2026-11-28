import { expect, test } from "./fixtures.ts";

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
