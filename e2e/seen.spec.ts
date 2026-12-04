import { expect, fakePush, seedExpense, seedGroup, test } from "./fixtures.ts";

const TIME = /\d{1,2}:\d{2} [AP]M/;

test("an expense shows who has notifications on and has seen it", async ({
  as,
}) => {
  const ana = await as("Ana");
  const ben = await as("Ben");
  const cy = await as("Cy");
  const dee = await as("Dee");
  const groupId = await seedGroup(ana, [ben, cy, dee]);
  const id = await seedExpense(ana, groupId, "Groceries", 6000, ana, [
    ana,
    ben,
    cy,
  ]);
  const sub = await ben.api.post("/api/push/subscriptions", {
    data: {
      endpoint: `https://push.example.com/${ben.email}`,
      keys: { p256dh: "fake-key", auth: "fake-auth" },
    },
  });
  expect(sub.ok(), await sub.text()).toBe(true);
  const tapped = await ben.api.post(`/api/expenses/${id}/seen`, {
    data: { event: "opened" },
  });
  expect(tapped.status()).toBe(204);

  const cyPage = await cy.page();
  const viewed = cyPage.waitForResponse(
    (r) => r.url().endsWith(`/api/expenses/${id}/seen`) && r.status() === 204,
  );
  await cyPage.goto(`/expenses/${id}`);
  await viewed;
  const cySeen = cyPage.getByRole("list", { name: "Seen" });
  await expect(cySeen.getByRole("listitem")).toHaveCount(1);
  await expect(cySeen).toContainText(
    /^Ben: delivered \d{1,2}:\d{2} [AP]M, opened \d{1,2}:\d{2} [AP]M, not viewed yet$/,
  );

  const page = await ana.page();
  await page.goto(`/expenses/${id}`);
  const rows = page.getByRole("list", { name: "Seen" }).getByRole("listitem");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText(TIME);
  await expect(rows.nth(1)).toHaveText(
    new RegExp(`^Cy: notifications off, viewed ${TIME.source}$`),
  );

  await page.goto("/profile");
  await expect(
    page.getByText(
      "People in your groups can see whether your notifications are on, and when you've seen a bill.",
    ),
  ).toBeVisible();
});

test("an expense page offers notifications in a compact card, and others see who said not now or blocked them", async ({
  as,
}) => {
  const ana = await as("Ana");
  const ben = await as("Ben");
  const cy = await as("Cy");
  const groupId = await seedGroup(ana, [ben, cy]);
  const id = await seedExpense(ana, groupId, "Water", 3000, ana, [
    ana,
    ben,
    cy,
  ]);

  const benPage = await ben.page();
  await fakePush(benPage);
  await benPage.goto(`/expenses/${id}`);
  const card = benPage.getByTestId("install-banner");
  await expect(card).toContainText("Turn on notifications");
  await expect(card).toContainText("Get told when a bill you're on is added.");
  await card.getByRole("button", { name: "Not now" }).click();
  await expect(card).toHaveCount(0);
  await benPage.goto("/");
  await expect(benPage.getByTestId("overall")).toBeVisible();
  await expect(benPage.getByTestId("install-banner")).toHaveCount(0);

  const cyPage = await cy.page();
  await fakePush(cyPage, "denied");
  await cyPage.goto(`/expenses/${id}`);
  await cyPage
    .getByTestId("install-banner")
    .getByRole("button", { name: "Turn on" })
    .click();
  await expect(cyPage.getByTestId("install-banner")).toContainText(
    "Notifications are blocked for divvy",
  );

  const page = await ana.page();
  await page.goto(`/expenses/${id}`);
  const rows = page.getByRole("list", { name: "Seen" }).getByRole("listitem");
  await expect(rows.nth(0)).toHaveText(
    new RegExp(
      `^Ben: notifications off \\(dismissed ${TIME.source}\\), viewed ${TIME.source}$`,
    ),
  );
  await expect(rows.nth(1)).toHaveText(
    new RegExp(`^Cy: notifications blocked, viewed ${TIME.source}$`),
  );
});
