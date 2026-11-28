import { expect, test } from "./fixtures.ts";

test("Profile groups its settings into Account, This device and Advanced, then Sign out", async ({
  as,
}) => {
  const ana = await as("Ana");
  const page = await ana.page();
  await page.goto("/profile");

  // A visible headline; the h1 stays the one screen readers hear.
  await expect(
    page.locator("main").getByText("Profile", { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Profile");

  await expect(
    page.locator("main").getByRole("heading", { level: 2 }),
  ).toHaveText(["Account", "This device", "Advanced"]);

  const account = page.getByRole("region", { name: "Account" });
  await expect(account.getByTestId("user-email")).toHaveText(ana.email);
  await expect(account.getByLabel("Your name")).toBeVisible();
  await expect(account.getByLabel("Venmo username")).toBeVisible();
  await expect(
    account.getByRole("region", { name: "Sign-in emails" }),
  ).toBeVisible();

  const device = page.getByRole("region", { name: "This device" });
  await expect(
    device.getByRole("switch", { name: /Notifications on this device/ }),
  ).toBeVisible();
  await expect(device.getByTestId("app-version")).toBeVisible();
  await expect(
    device.getByRole("button", { name: "Check for updates" }),
  ).toBeVisible();
  await expect(
    device
      .getByRole("button", { name: "Check for updates" })
      .locator("svg.lucide-refresh-cw"),
  ).toHaveCount(1);

  const advanced = page.getByRole("region", { name: "Advanced" });
  await expect(
    advanced.getByRole("region", { name: "Assistant access" }),
  ).toBeVisible();

  // Sign out comes after every section.
  const signOut = page.getByRole("link", { name: "Sign out" });
  const a = (await advanced.boundingBox())!;
  expect((await signOut.boundingBox())!.y).toBeGreaterThan(a.y + a.height - 1);
});
