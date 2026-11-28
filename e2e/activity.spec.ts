import { expect, hydrated, seedExpense, seedGroup, test } from "./fixtures.ts";

test("activity rows open the expense or payment they are about", async ({
  as,
}) => {
  const [ana, ben] = await Promise.all([as("Ana"), as("Ben")]);
  const groupId = await seedGroup(ana, [ben]);
  const expenseId = await seedExpense(ana, groupId, "Rent", 10000, ana, [
    ana,
    ben,
  ]);
  const pay = await ben.api.post(`/api/groups/${groupId}/payments`, {
    data: {
      fromMember: ben.memberId,
      toMember: ana.memberId,
      cents: 5000,
      date: "2026-10-05",
      note: "cash",
    },
  });
  expect(pay.ok(), await pay.text()).toBe(true);
  const paymentId = ((await pay.json()) as { id: number }).id;

  const page = await ana.page();
  await page.goto("/");
  const feed = page.getByRole("list", { name: "Activity" });
  await expect(
    feed.getByRole("link", { name: /added "Rent"/ }),
  ).toHaveAttribute("href", `/expenses/${expenseId}`);
  await feed.getByRole("link", { name: /Ben paid you \$50\.00/ }).click();
  await expect(page).toHaveURL(new RegExp(`/payments/${paymentId}$`));
  await expect(page.getByTestId("payment-sentence")).toHaveText(
    "Ben paid you $50.00",
  );
  await expect(page.getByText("cash")).toBeVisible();
  await expect(page.getByText(/Recorded by Ben/)).toBeVisible();
  // Ana is in the payment, so she may delete it; there is no edit.
  await expect(
    page.getByRole("button", { name: "Delete payment" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: /Edit/ })).toHaveCount(0);
});

test("the group list opens a payment like an expense; outsiders read only", async ({
  as,
}) => {
  const [ana, ben, cy] = await Promise.all([as("Ana"), as("Ben"), as("Cy")]);
  const groupId = await seedGroup(ana, [ben, cy]);
  const pay = await ben.api.post(`/api/groups/${groupId}/payments`, {
    data: {
      fromMember: ben.memberId,
      toMember: ana.memberId,
      cents: 1500,
      date: "2026-10-05",
    },
  });
  expect(pay.ok(), await pay.text()).toBe(true);
  const paymentId = ((await pay.json()) as { id: number }).id;

  const page = await cy.page();
  await page.goto(`/groups/${groupId}`);
  await page.getByRole("link", { name: /Ben paid Ana.*\$15\.00/ }).click();
  await expect(page).toHaveURL(new RegExp(`/payments/${paymentId}$`));
  await expect(page.getByTestId("payment-sentence")).toHaveText(
    "Ben paid Ana $15.00",
  );
  await expect(
    page.getByRole("button", { name: "Delete payment" }),
  ).toHaveCount(0);
  await expect(page.getByText(/can delete it/)).toBeVisible();
});

test("the activity page pages back and filters by group", async ({ as }) => {
  const [ana, ben] = await Promise.all([as("Ana"), as("Ben")]);
  const flat = await seedGroup(ana, [ben], "Flat");
  const trip = await seedGroup(ana, [], "Trip");
  await seedExpense(ana, trip, "Train", 4000, ana, [ana]);
  for (let i = 1; i <= 50; i++)
    await seedExpense(ana, flat, `Snack ${i}`, 100 + i, ana, [ana, ben]);

  const page = await ana.page();
  await page.goto("/");
  await page.getByRole("link", { name: "See all activity" }).click();
  await expect(page).toHaveURL(/\/activity$/);
  const feed = page.getByRole("list", { name: "Activity" });
  await expect(feed.getByRole("listitem")).toHaveCount(50);
  await expect(feed).toContainText('You added "Snack 50"');
  await expect(feed).not.toContainText("Train");

  await page.getByRole("link", { name: "Older" }).click();
  await expect(feed.getByRole("listitem")).toHaveCount(1);
  await expect(feed).toContainText('You added "Train" ($40.00)');
  await expect(page.getByRole("link", { name: "Older" })).toHaveCount(0);
  await page.getByRole("link", { name: "Newest" }).click();
  await expect(feed).toContainText('You added "Snack 50"');

  const groups = page.getByRole("list", { name: "Group" });
  await groups.getByRole("link", { name: /Trip/ }).click();
  await expect(page).toHaveURL(new RegExp(`/activity\\?group=${trip}$`));
  await expect(groups.getByRole("link", { name: /Trip/ })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(feed.getByRole("listitem")).toHaveCount(1);
  await expect(feed).toContainText('You added "Train"');
});

test("recently deleted lists what can come back, and Restore brings it back", async ({
  as,
}) => {
  const [ana, ben] = await Promise.all([as("Ana"), as("Ben")]);
  const groupId = await seedGroup(ana, [ben]);
  const id = await seedExpense(ana, groupId, "Lamp", 3000, ana, [ana, ben]);
  const del = await ana.api.delete(`/api/expenses/${id}`);
  expect(del.ok(), await del.text()).toBe(true);

  // Ben didn't add or pay it, so he sees it but can't restore it.
  const pb = await ben.page();
  await pb.goto("/activity?deleted=1");
  await expect(
    pb.getByRole("list", { name: "Activity" }).getByRole("listitem"),
  ).toHaveCount(1);
  await expect(pb.getByRole("button", { name: /^Restore/ })).toHaveCount(0);
  await expect(pb.getByText(/can restore it/)).toBeVisible();

  const page = await ana.page();
  await page.goto("/activity");
  await page.getByRole("link", { name: "Recently deleted" }).click();
  await expect(page).toHaveURL(/\/activity\?deleted=1$/);
  const row = page
    .getByRole("list", { name: "Activity" })
    .getByRole("listitem");
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('You deleted "Lamp" ($30.00)');
  // A deleted expense has no page to open.
  await expect(row.getByRole("link")).toHaveCount(0);
  await hydrated(page);
  await row
    .getByRole("button", { name: 'Restore: You deleted "Lamp" ($30.00)' })
    .click();
  await expect(page.getByRole("status")).toContainText("Expense restored");
  await expect(page.getByText("Nothing deleted is waiting")).toBeVisible();

  await page.getByRole("link", { name: "Everything" }).click();
  await expect(
    page.getByRole("link", { name: /You restored "Lamp"/ }),
  ).toHaveAttribute("href", `/expenses/${id}`);
});
