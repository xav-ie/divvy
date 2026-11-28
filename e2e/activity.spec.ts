import { expect, seedExpense, seedGroup, test } from "./fixtures.ts";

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
