import { expect, hydrated, seedGroup, test } from "./fixtures.ts";

const now = new Date();
const monthName = now.toLocaleString("en-US", {
  month: "long",
  year: "numeric",
});
const short = now.toLocaleString("en-US", { month: "short" });
const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

// Bills here are due on the 1st, so this month is due on any day.

test("repeating bills: nothing posts by itself; Add it opens the form prefilled and updates the amount", async ({
  as,
}) => {
  const [ana, ben] = await Promise.all([as("Ana"), as("Ben")]);
  const groupId = await seedGroup(ana, [ben]);
  const page = await ana.page();
  const all = page.getByRole("list", { name: "Repeating bills", exact: true });
  const due = page.getByRole("region", { name: "Due" });

  await page.goto(`/groups/${groupId}?tab=recurring`);
  await hydrated(page);
  await expect(
    page.getByText("For bills that come every month, like rent"),
  ).toBeVisible();

  await page.getByRole("link", { name: "Add repeating bill" }).click();
  await hydrated(page);
  await page.getByLabel("Title").fill("Rent");
  await page.getByRole("button", { name: "Save repeating bill" }).click();
  await expect(page.getByText("Enter an amount above $0.00")).toBeVisible();
  await page.getByLabel("Usual amount").fill("1200");
  // No "include this month" question any more.
  await expect(page.getByRole("radiogroup", { name: /Include/ })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: "Save repeating bill" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved Rent");
  await hydrated(page);

  const rent = all.getByRole("listitem", { name: "Rent" });
  await expect(rent).toContainText(`Due for ${monthName}`);
  await expect(rent).toContainText("You pay");
  const row = due.getByRole("listitem", { name: `Rent for ${monthName}` });
  await expect(row).toContainText("Rent is due · $1,200.00");

  // Nothing was added: Expenses shows the same due row and no expense.
  await page.goto(`/groups/${groupId}`);
  await hydrated(page);
  await expect(
    page.getByText("No expenses yet. Add the first one."),
  ).toBeVisible();
  await expect(row).toBeVisible();

  await row.getByRole("link", { name: "Add it" }).click();
  await expect(page).toHaveURL(
    new RegExp(`/groups/${groupId}/expenses/new\\?recurring=\\d+&month=${ym}$`),
  );
  await hydrated(page);
  await expect(page.getByLabel("Title")).toHaveValue("Rent");
  await expect(page.getByLabel("Amount", { exact: true })).toHaveValue(
    "1200.00",
  );
  await expect(page.getByLabel("Date")).toHaveValue(`${ym}-01`);
  // A bill that varies: change the amount before saving.
  await page.getByLabel("Amount", { exact: true }).fill("1250");
  await page.getByRole("button", { name: "Save expense" }).click();
  await expect(page.getByRole("status")).toHaveText("Added Rent");
  await hydrated(page);
  await expect(due).toHaveCount(0);
  const bill = page.getByRole("link", { name: /Rent/ });
  await expect(bill).toContainText("$1,250.00");

  // Handled for this month; the usual amount follows what was added.
  await page.goto(`/groups/${groupId}?tab=recurring`);
  await hydrated(page);
  await expect(due).toHaveCount(0);
  await expect(rent).toContainText("$1,250.00");
  await expect(rent).toContainText("Next due");

  await rent.getByRole("button", { name: "Pause" }).click();
  await expect(rent).toContainText(
    "Paused: it won't come due until you resume it",
  );
  await rent.getByRole("button", { name: "Resume" }).click();
  await expect(rent).toContainText("Next due");

  await rent.getByRole("link", { name: "Edit" }).click();
  await hydrated(page);
  await expect(page.getByLabel("Title")).toHaveValue("Rent");
  await expect(page.getByLabel("Usual amount")).toHaveValue("1250.00");
  await page.getByLabel("Title").fill("Rent and parking");
  await page.getByRole("button", { name: "Save repeating bill" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved Rent and parking");
  await hydrated(page);

  const renamed = all.getByRole("listitem", { name: "Rent and parking" });
  await renamed.getByRole("button", { name: "Delete" }).click();
  await renamed.getByRole("button", { name: "Delete" }).last().click();
  await expect(page.getByRole("status")).toHaveText("Deleted Rent and parking");
  await expect(
    all.getByRole("listitem", { name: "Rent and parking" }),
  ).toHaveCount(0);
});

test("Home lists due bills from every group, and Skip this month records it", async ({
  as,
}) => {
  const [ana, ben] = await Promise.all([as("Ana"), as("Ben")]);
  const groupId = await seedGroup(ana, [ben]);
  const both = { [ana.memberId]: 1, [ben.memberId]: 1 };
  const t = await ana.api.post(`/api/groups/${groupId}/recurring`, {
    data: {
      title: "Water",
      dayOfMonth: 1,
      amountCents: 3000,
      split: both,
      payerMemberId: ana.memberId,
    },
  });
  expect(t.ok(), await t.text()).toBe(true);

  const page = await ana.page();
  await page.goto("/");
  await hydrated(page);
  const due = page.getByRole("region", { name: "Due" });
  const water = due.getByRole("listitem", { name: `Water for ${monthName}` });
  await expect(water).toContainText("Water is due · $30.00");
  await water.getByRole("button", { name: "Skip this month" }).click();
  await expect(page.getByRole("status")).toHaveText(
    `Skipped Water for ${monthName}`,
  );
  await expect(due).toHaveCount(0);
  await expect(
    page.getByText(`You skipped "Water" for ${monthName}`),
  ).toBeVisible();

  // A handled month's Add it link no longer opens a form.
  await page.goto(
    `/groups/${groupId}/expenses/new?recurring=${(await t.json()).id}&month=${ym}`,
  );
  await expect(
    page.getByText(`"Water" is already added or skipped for ${monthName}.`),
  ).toBeVisible();
  await expect(page.getByRole("form", { name: "Add expense" })).toHaveCount(0);
});

test("an upcoming bill says when it's next due, and the list never flashes empty", async ({
  as,
}) => {
  test.skip(now.getDate() >= 28, "needs the 28th still ahead this month");
  const [ana, ben] = await Promise.all([as("Ana"), as("Ben")]);
  const groupId = await seedGroup(ana, [ben]);
  const page = await ana.page();
  const all = page.getByRole("list", { name: "Repeating bills", exact: true });
  await page.addInitScript(() => {
    new MutationObserver(() => {
      if (document.body?.innerText.includes("For bills that come every month"))
        (window as unknown as { sawEmpty: boolean }).sawEmpty = true;
    }).observe(document, {
      subtree: true,
      childList: true,
      characterData: true,
    });
  });
  await page.goto(`/groups/${groupId}/recurring/new`);
  await hydrated(page);
  await page.getByLabel("Title").fill("Phone");
  await page.getByLabel("Usual amount").fill("45");
  await page.getByLabel("Day of the month").selectOption("28");
  await page.getByRole("button", { name: "Save repeating bill" }).click();
  const row = all.getByRole("listitem", { name: "Phone" });
  await expect(row).toContainText(`Next due ${short} 28`);
  await expect(page.getByRole("region", { name: "Due" })).toHaveCount(0);
  expect(
    await page.evaluate(
      () => (window as unknown as { sawEmpty?: boolean }).sawEmpty,
    ),
  ).toBeFalsy();
});

test("repeating bills have their own tab, listed open, and old links land there", async ({
  as,
}) => {
  const [ana, ben] = await Promise.all([as("Ana"), as("Ben")]);
  const groupId = await seedGroup(ana, [ben]);
  const both = { [ana.memberId]: 1, [ben.memberId]: 1 };
  await ana.api.post(`/api/groups/${groupId}/recurring`, {
    data: {
      title: "Internet",
      dayOfMonth: 1,
      amountCents: 6000,
      split: both,
      payerMemberId: ana.memberId,
    },
  });
  const page = await ana.page();
  const all = page.getByRole("list", { name: "Repeating bills", exact: true });
  const tabs = page.getByRole("navigation", { name: "Group sections" });
  const repeatingTab = tabs.getByRole("link", {
    name: "Repeating",
    exact: true,
  });
  await page.goto(`/groups/${groupId}`);
  await hydrated(page);
  // Expenses no longer ends in a collapsed recurring section.
  await expect(page.locator("details#recurring")).toHaveCount(0);
  await expect(all).toHaveCount(0);

  await repeatingTab.click();
  await expect(page).toHaveURL(
    new RegExp(`/groups/${groupId}\\?tab=recurring$`),
  );
  await hydrated(page);
  await expect(repeatingTab).toHaveAttribute("aria-current", "page");
  // Listed in full, nothing to expand.
  await expect(all.getByRole("listitem", { name: "Internet" })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Add repeating bill" }),
  ).toBeVisible();

  // The form's way back, on a fresh load, is the Repeating tab.
  await page.goto(`/groups/${groupId}/recurring/new`);
  await expect(
    page
      .locator(`a[href="/groups/${groupId}?tab=recurring"]`)
      .filter({ visible: true }),
  ).toHaveCount(1);

  // The old ?recurring=1 link and the old members page redirect to their tabs.
  await page.goto(`/groups/${groupId}?recurring=1`);
  await expect(page).toHaveURL(
    new RegExp(`/groups/${groupId}\\?tab=recurring$`),
  );
  await expect(all).toBeVisible();
  await page.goto(`/groups/${groupId}/members`);
  await expect(page).toHaveURL(new RegExp(`/groups/${groupId}\\?tab=members$`));
  await expect(
    tabs.getByRole("link", { name: "Members", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("list", { name: "Members" })).toBeVisible();
});
