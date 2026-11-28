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

test("Undo this edit puts an expense back as it was, once", async ({ as }) => {
  const [ana, ben] = await Promise.all([as("Ana"), as("Ben")]);
  const groupId = await seedGroup(ana, [ben]);
  const id = await seedExpense(ana, groupId, "Lamp", 3000, ana, [ana, ben]);
  const edit = await ana.api.put(`/api/expenses/${id}`, {
    data: {
      title: "Lamp shade",
      date: "2026-10-02",
      items: [
        {
          name: "Lamp shade",
          quantity: 1,
          unitCents: 4500,
          splitType: "equal",
          split: { [ana.memberId]: 1, [ben.memberId]: 1 },
        },
      ],
      payers: { [ana.memberId]: 4500 },
    },
  });
  expect(edit.ok(), await edit.text()).toBe(true);

  // Ben didn't add or pay it, so he can't undo the edit.
  const pb = await ben.page();
  await pb.goto("/activity");
  await expect(
    pb.getByRole("list", { name: "Activity" }).getByRole("listitem").first(),
  ).toContainText('Ana edited "Lamp shade" ($45.00)');
  await expect(pb.getByRole("button", { name: /^Undo this edit/ })).toHaveCount(
    0,
  );

  const page = await ana.page();
  await page.goto("/activity");
  await hydrated(page);
  // Only the edit offers it; adding the expense is not an edit.
  await expect(
    page.getByRole("button", { name: /^Undo this edit/ }),
  ).toHaveCount(1);
  await page
    .getByRole("button", {
      name: 'Undo this edit: You edited "Lamp shade" ($45.00)',
    })
    .click();
  await expect(page.getByRole("status")).toContainText("Edit undone");
  const feed = page.getByRole("list", { name: "Activity" });
  await expect(feed.getByRole("listitem").first()).toContainText(
    'You undid an edit to "Lamp" ($30.00)',
  );
  // The edit is no longer the latest change, so it can't be undone again.
  await expect(
    page.getByRole("button", { name: /^Undo this edit/ }),
  ).toHaveCount(0);

  await page.getByRole("link", { name: /You undid an edit to "Lamp"/ }).click();
  await expect(page).toHaveURL(new RegExp(`/expenses/${id}$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Lamp");
});

test("search on the activity page finds expenses across groups", async ({
  as,
}) => {
  const [ana, ben] = await Promise.all([as("Ana"), as("Ben")]);
  const flat = await seedGroup(ana, [ben], "Flat");
  const trip = await seedGroup(ana, [], "Trip");
  const dinner = await seedExpense(ana, flat, "Dinner out", 6000, ana, [
    ana,
    ben,
  ]);
  const late = await seedExpense(ana, trip, "Late dinner", 2000, ana, [ana]);
  await seedExpense(ana, flat, "Rent", 9000, ana, [ana, ben]);

  const page = await ana.page();
  await page.goto("/activity");
  // The find field leads with a search icon.
  // (Quick find's dialog has its own.)
  await expect(
    page.getByRole("main").locator("form[role=search] svg.lucide-search"),
  ).toHaveCount(1);
  await page.getByRole("searchbox", { name: "Find an expense" }).fill("DINNER");
  await page.getByRole("button", { name: "Find" }).click();
  const matches = page.getByRole("list", { name: "Matching expenses" });
  await expect(matches.getByRole("link")).toHaveCount(2);
  await expect(matches.getByRole("link").nth(0)).toHaveAttribute(
    "href",
    new RegExp(`/expenses/(${dinner}|${late})$`),
  );
  await expect(matches).toContainText("Trip");
  await expect(matches).not.toContainText("Rent");
  // A search shows only its matches, not the activity under them.
  await expect(
    page.getByRole("list", { name: "Activity", exact: true }),
  ).toHaveCount(0);

  // Picking a group keeps the search, and searching keeps the group.
  const main = page.getByRole("main");
  await main.getByRole("link", { name: "🏠 Trip", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`q=DINNER.*group=${trip}`));
  await expect(matches.getByRole("link")).toHaveCount(1);
  await expect(matches.getByRole("link")).toHaveAttribute(
    "href",
    `/expenses/${late}`,
  );
  await page.getByRole("searchbox", { name: "Find an expense" }).fill("rent");
  await page.getByRole("button", { name: "Find" }).click();
  await expect(page).toHaveURL(new RegExp(`group=${trip}.*q=rent`));
  await expect(main.getByRole("status")).toHaveText(
    "No expense title has “rent” in it.",
  );

  // Recently deleted keeps it too, and finds deletes by what they said.
  expect((await ana.api.delete(`/api/expenses/${dinner}`)).ok()).toBe(true);
  await page.goto(`/activity?q=dinner`);
  await main.getByRole("link", { name: "Recently deleted" }).click();
  await expect(page).toHaveURL(/q=dinner.*deleted=1/);
  const deleted = page.getByRole("list", { name: "Activity", exact: true });
  await expect(deleted.getByRole("listitem")).toHaveCount(1);
  await expect(deleted).toContainText('deleted "Dinner out"');

  // Clear search goes back to the whole list, filters kept.
  await main.getByRole("link", { name: "Clear search" }).click();
  await expect(page).toHaveURL(/\/activity\?deleted=1$/);
  await expect(
    page.getByRole("searchbox", { name: "Find an expense" }),
  ).toHaveValue("");
  await expect(main.getByRole("link", { name: "Clear search" })).toHaveCount(0);
  await expect(
    ana.api.post(`/api/expenses/${dinner}/restore`).then((r) => r.ok()),
  ).resolves.toBe(true);

  // Ben is not in Trip, so he finds only the Flat dinner.
  const pb = await ben.page();
  await pb.goto("/activity?q=dinner");
  const his = pb.getByRole("list", { name: "Matching expenses" });
  await expect(his.getByRole("link")).toHaveCount(1);
  await expect(his.getByRole("link")).toHaveAttribute(
    "href",
    `/expenses/${dinner}`,
  );
});

test("quick find opens with / and goes to the expense on Enter", async ({
  as,
}, info) => {
  test.skip(info.project.name !== "desktop", "a keyboard shortcut");
  const ana = await as("Ana");
  const groupId = await seedGroup(ana, []);
  const id = await seedExpense(ana, groupId, "Water bill", 4000, ana, [ana]);

  const page = await ana.page();
  await page.goto("/activity");
  await hydrated(page);
  await page.locator("body").press("/");
  const dialog = page.getByRole("dialog", { name: "Find an expense" });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator("svg.lucide-search")).toHaveCount(1);
  await dialog.getByRole("combobox").fill("water");
  await expect(dialog.getByRole("option")).toHaveCount(1);
  await expect(dialog.getByRole("option")).toContainText("Water bill");
  await dialog.getByRole("combobox").press("Enter");
  await expect(page).toHaveURL(new RegExp(`/expenses/${id}$`));

  // Every page has it, once.
  await page.goto("/groups");
  await hydrated(page);
  await expect(
    page.getByRole("dialog", { name: "Find an expense", includeHidden: true }),
  ).toHaveCount(1);
  await page.locator("body").press("Control+k");
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});
