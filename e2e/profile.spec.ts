import { expect, hydrated, saveVenmo, test } from "./fixtures.ts";

test("Profile groups its settings into Account, This device and Assistant access, then Sign out", async ({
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
  ).toHaveText(["Account", "This device", "Assistant access"]);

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

  const assistant = page.getByRole("region", { name: "Assistant access" });
  await expect(assistant.getByTestId("mcp-url")).toHaveText(
    new URL("/mcp", page.url()).href,
  );
  await expect(
    assistant.getByRole("button", { name: "Copy MCP address" }),
  ).toBeVisible();

  // Sign out comes after every section.
  const signOut = page.getByRole("link", { name: "Sign out" });
  const a = (await assistant.boundingBox())!;
  expect((await signOut.boundingBox())!.y).toBeGreaterThan(a.y + a.height - 1);
});

test("a failed save takes down the last save's toast, and errors show offline", async ({
  as,
}) => {
  const ana = await as("Ana");
  await saveVenmo(ana, "ana-pays");
  const page = await ana.page();
  await page.goto("/profile");
  await hydrated(page);

  // Save name waits for a change, and a blank name says why.
  const name = page.getByLabel("Your name");
  const save = page.getByRole("button", { name: "Save name" });
  await expect(save).toBeDisabled();
  await name.fill("");
  await expect(page.getByText("Enter your name")).toBeVisible();
  await expect(save).toBeDisabled();
  await name.fill("Ana B");
  await save.click();
  await expect(page.getByRole("status")).toHaveText("Name saved");
  await expect(save).toBeDisabled();

  await page.route("**/api/**", (r) => r.abort());
  await name.fill("Ana C");
  await save.click();
  const profile = page.getByRole("form", { name: "Profile" });
  await expect(profile.getByRole("alert")).toHaveText(
    "Couldn't reach the server. Check your connection.",
  );
  await expect(page.locator("#toasts .snackbar")).toHaveCount(0);

  // Removing a Venmo username that fails says so on its card.
  const venmo = page.getByRole("region", { name: "Your Venmo" });
  await venmo.getByRole("button", { name: "Remove" }).click();
  await expect(venmo.getByRole("alert")).toHaveText(
    "Couldn't reach the server. Check your connection.",
  );
});

test("an inline confirm takes focus and gives it back on Cancel or Escape", async ({
  as,
}) => {
  const ana = await as("Ana");
  await ana.api.post("/api/tokens", { data: { name: "Laptop" } });
  const page = await ana.page();
  await page.goto("/profile");
  await hydrated(page);

  const revoke = page.getByRole("button", { name: "Revoke" });
  await revoke.click();
  const ask = page.getByRole("group", { name: /Revoke "Laptop"/ });
  await expect(ask.getByRole("button", { name: "Cancel" })).toBeFocused();
  await ask.getByRole("button", { name: "Cancel" }).click();
  await expect(revoke).toBeFocused();

  await revoke.press("Enter");
  await expect(ask.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(ask).toHaveCount(0);
  await expect(revoke).toBeFocused();
});

test("removing the Venmo username can be undone from its toast", async ({
  as,
}) => {
  const ana = await as("Ana");
  await saveVenmo(ana, "ana-pays");
  const page = await ana.page();
  await page.goto("/profile");
  await hydrated(page);

  await page
    .getByRole("region", { name: "Your Venmo" })
    .getByRole("button", { name: "Remove" })
    .click();
  await expect(page.getByLabel("Venmo username")).toHaveValue("");
  const toast = page.locator("#toasts .snackbar");
  await expect(toast).toContainText("Venmo username removed");
  await toast.getByRole("button", { name: "Undo" }).click();

  await expect(page.getByRole("status")).toHaveText(
    "Venmo username restored: @ana-pays",
  );
  const saved = page.getByRole("region", { name: "Your Venmo" });
  await expect(saved).toContainText("@ana-pays");
  await expect(saved.getByTestId("venmo-photo")).toBeVisible();
  const me = await (await ana.api.get("/api/me")).json();
  expect(me).toMatchObject({ venmo: "ana-pays", venmoStatus: "found" });
});
