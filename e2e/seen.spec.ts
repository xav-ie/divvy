import { expect, seedExpense, seedGroup, test } from "./fixtures.ts";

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
