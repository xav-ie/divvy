import { expect, seedExpense, seedGroup, test } from "./fixtures.ts";

test("nav links show an icon and a label; tab pages don't repeat their name", async ({
  as,
}) => {
  const ana = await as("Ana");
  await seedGroup(ana, [], "Maple St");
  const page = await ana.page();

  for (const [href, label] of [
    ["/", "Home"],
    ["/groups", "Groups"],
    ["/activity", "Activity"],
    ["/profile", "Profile"],
  ] as const) {
    await page.goto(href);
    const nav = page.getByRole("navigation", { name: "Main" });
    await expect(nav.getByRole("link", { name: label })).toHaveCount(1);
    const link = nav.getByRole("link", { name: label, exact: true });
    await expect(link).toHaveAttribute("aria-current", "page");
    await expect(link).toHaveAttribute("data-state", "current");
    await expect(link.locator("svg")).toHaveAttribute("aria-hidden", "true");
    const box = (await link.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    // The page still has its h1 for screen readers, but it isn't shown in the header.
    const h1 = page.getByRole("heading", { level: 1 });
    await expect(h1).toHaveText(label);
    expect(
      await h1.evaluate((el) => el.getBoundingClientRect().width),
    ).toBeLessThanOrEqual(1);
    // Every destination but Home shows its name as a headline instead.
    if (href !== "/")
      await expect(page.locator("main > p.display").first()).toHaveText(label);
    await expect(
      page.getByRole("navigation", { name: "Breadcrumb" }),
    ).toHaveCount(0);
    await expect(page.getByRole("link", { name: /^Back to/ })).toHaveCount(0);
  }
});

test("Add expense floats over Home, Groups, Activity and a group, never over content", async ({
  as,
}, info) => {
  test.skip(info.project.name !== "phone", "the phone bar");
  const ana = await as("Ana");
  const groupId = await seedGroup(ana, [], "Maple St");
  for (let i = 0; i < 12; i++)
    await seedExpense(ana, groupId, `Snack ${i}`, 100 + i, ana, [ana]);
  const page = await ana.page();
  const nav = page.getByRole("navigation", { name: "Main" });
  const fab = nav.getByRole("link", { name: "Add expense" });

  for (const [href, to] of [
    ["/", "/expenses/new"],
    ["/groups", "/expenses/new"],
    ["/activity", "/expenses/new"],
    [`/groups/${groupId}`, `/groups/${groupId}/expenses/new`],
  ] as const) {
    await page.goto(href);
    await expect(fab).toHaveAttribute("href", to);
    await expect(fab.locator("svg")).toHaveAttribute("aria-hidden", "true");
    const f = (await fab.boundingBox())!;
    expect(f.height).toBeGreaterThanOrEqual(56);
    // Above the bar, and the end of the page scrolls clear of it.
    const bar = (await nav.boundingBox())!;
    expect(f.y + f.height).toBeLessThanOrEqual(bar.y);
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    const end = await page
      .getByRole("main")
      .evaluate((m) => m.lastElementChild!.getBoundingClientRect().bottom);
    expect(end).toBeLessThanOrEqual(f.y);
  }

  await page.goto("/profile");
  await expect(fab).toHaveCount(0);
  const expenseId = await seedExpense(ana, groupId, "Rent", 9000, ana, [ana]);
  await page.goto(`/expenses/${expenseId}`);
  await expect(fab).toHaveCount(0);
  await page.goto("/groups/999999");
  await expect(fab).toHaveCount(0);
});

test("sub-pages read as inside their parent: back to the parent, breadcrumb, tab marked inside", async ({
  as,
}, info) => {
  const ana = await as("Ana");
  const groupId = await seedGroup(ana, [], "Maple St");
  const page = await ana.page();
  const desktop = info.project.name === "desktop";

  const expenseId = await seedExpense(ana, groupId, "Electric", 8450, ana, [
    ana,
  ]);
  await page.goto(`/expenses/${expenseId}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Electric");
  const groupsTab = page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Groups", exact: true });
  await expect(groupsTab).toHaveAttribute("data-state", "inside");
  await expect(groupsTab).not.toHaveAttribute("aria-current", "page");

  const back = page.getByRole("link", { name: "Back to 🏠 Maple St" });

  if (desktop) {
    // One bar everywhere: the trail sits inline after the brand, no second row.
    const brand = page.getByRole("link", { name: "divvy" });
    await expect(brand).toBeVisible();
    await expect(back).toBeHidden();
    const crumbs = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(crumbs.getByRole("listitem")).toHaveText([
      /Groups/,
      /Maple St/,
      /Electric/,
    ]);
    await expect(crumbs.locator('[aria-current="page"]')).toHaveText(
      /Electric/,
    );
    const b = (await brand.boundingBox())!;
    const c = (await crumbs.boundingBox())!;
    expect(Math.abs(b.y + b.height / 2 - (c.y + c.height / 2))).toBeLessThan(4);
    // The header is as tall as on a tab page, so nothing shifts.
    const subHeight = (await page.locator("header").boundingBox())!.height;
    await page.goto("/groups");
    expect((await page.locator("header").boundingBox())!.height).toBe(
      subHeight,
    );
    await page.goBack();
    await crumbs.getByRole("link", { name: "Groups" }).click();
    await expect(page).toHaveURL(/\/groups$/);
  } else {
    // Phones: the back button names the parent and the title sits under it.
    await expect(back).toBeVisible();
    expect((await back.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await expect(back).toContainText("Maple St");
    const title = page.getByRole("heading", { level: 1 });
    const t = (await title.boundingBox())!;
    expect(t.y).toBeGreaterThan((await back.boundingBox())!.y);
    await back.click();
    await expect(page).toHaveURL(new RegExp(`/groups/${groupId}$`));
    await expect(
      page.getByRole("link", { name: "Back to Groups" }),
    ).toBeVisible();
  }
});

test("back and the breadcrumb return to the page you came from", async ({
  as,
}, info) => {
  const [ana, ben] = await Promise.all([as("Ana"), as("Ben")]);
  const groupId = await seedGroup(ana, [ben], "Maple St");
  const expenseId = await seedExpense(ana, groupId, "Electric", 8450, ana, [
    ana,
    ben,
  ]);
  const page = await ana.page();
  const desktop = info.project.name === "desktop";

  // Opened from Ben's drill-down, not from the group it belongs to.
  await page.goto(`/people/${ben.memberId}`);
  await page.getByRole("link", { name: /Electric/ }).click();
  await expect(page).toHaveURL(new RegExp(`/expenses/${expenseId}$`));
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Electric");
  const length = await page.evaluate(() => history.length);

  if (desktop) {
    const crumbs = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(crumbs.getByRole("listitem")).toHaveText([
      /Home/,
      /Ben/,
      /Electric/,
    ]);
    await crumbs.getByRole("link", { name: "Ben" }).click();
  } else {
    const back = page.getByRole("link", { name: "Back to Ben" });
    await expect(back).toBeVisible();
    await expect(back).toContainText("Ben");
    await back.click();
  }
  await expect(page).toHaveURL(new RegExp(`/people/${ben.memberId}$`));
  // It stepped back in history rather than stacking a page: forward returns.
  expect(await page.evaluate(() => history.length)).toBe(length);
  await page.goForward();
  await expect(page).toHaveURL(new RegExp(`/expenses/${expenseId}$`));

  // A new tab has no history to follow: the fixed trail through the group.
  const fresh = await page.context().newPage();
  await fresh.goto(`/expenses/${expenseId}`);
  if (desktop)
    await expect(
      fresh
        .getByRole("navigation", { name: "Breadcrumb" })
        .getByRole("listitem"),
    ).toHaveText([/Groups/, /Maple St/, /Electric/]);
  else
    await expect(
      fresh.getByRole("link", { name: "Back to 🏠 Maple St" }),
    ).toBeVisible();
});

test("a group drill-down marks only Groups as the parent tab", async ({
  as,
}) => {
  const [ana, ben] = await Promise.all([as("Ana"), as("Ben")]);
  const groupId = await seedGroup(ana, [ben], "Maple St");
  const page = await ana.page();
  await page.goto(`/people/${ben.memberId}?groupId=${groupId}`);
  const main = page.getByRole("navigation", { name: "Main" });
  await expect(
    main.getByRole("link", { name: "Groups", exact: true }),
  ).toHaveAttribute("data-state", "inside");
  await expect(
    main.getByRole("link", { name: "Home", exact: true }),
  ).not.toHaveAttribute("data-state", /./);
  // Phones show a back button to the group; desktop shows it in the breadcrumb.
  await expect(
    page.getByRole("link", { name: /Maple St/ }).filter({ visible: true }),
  ).toHaveCount(1);
});

test("a group's tabs are Expenses, Balances, Recurring and Members; wide screens show balances beside the list", async ({
  as,
}, info) => {
  const [ana, ben] = await Promise.all([as("Ana"), as("Ben")]);
  const groupId = await seedGroup(ana, [ben], "Maple St");
  await seedExpense(ana, groupId, "Rent", 10000, ana, [ana, ben]);
  const page = await ana.page();
  await page.goto(`/groups/${groupId}`);
  const tabs = page.getByRole("navigation", { name: "Group sections" });
  await expect(tabs.getByRole("link")).toHaveText([
    "Expenses",
    "Balances",
    "Recurring",
    "Members",
  ]);
  for (const name of ["Expenses", "Balances", "Recurring", "Members"]) {
    if (name !== "Expenses")
      await tabs.getByRole("link", { name, exact: true }).click();
    await expect(tabs.locator('[aria-current="page"]')).toHaveText(name);
  }

  // One primary action, one outlined, and the rest in the More menu.
  await page.goto(`/groups/${groupId}`);
  const expenses = page.getByRole("region", { name: "Expenses" });
  await expect(expenses.getByRole("link", { name: "Add expense" })).toHaveClass(
    /\bbtn-primary\b/,
  );
  await expect(
    expenses.getByRole("link", { name: "Settle up", exact: true }),
  ).toHaveClass(/\bbtn-secondary\b/);
  await expect(
    page.getByRole("link", { name: "Export CSV" }).filter({ visible: true }),
  ).toHaveCount(0);

  const side = page.getByTestId("side-balances");
  if (info.project.name === "desktop") {
    await expect(side).toBeVisible();
    await expect(
      side.getByRole("list", { name: "Who owes whom" }),
    ).toContainText("Ben owes you $50.00");
    const list = (await expenses.boundingBox())!;
    const aside = (await side.boundingBox())!;
    expect(aside.x).toBeGreaterThanOrEqual(list.x + list.width);
    expect(Math.abs(aside.y - list.y)).toBeLessThan(4);
  } else {
    await expect(side).toBeHidden();
  }
});

test("navigation swaps pages in place, moves focus to the new heading, and still guards forms", async ({
  as,
}) => {
  const ana = await as("Ana");
  const groupId = await seedGroup(ana, [], "Maple St");
  const page = await ana.page();
  await page.goto("/");
  await page.evaluate(() => ((window as unknown as { stay: number }).stay = 1));

  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Groups", exact: true })
    .click();
  await expect(page).toHaveURL(/\/groups$/);
  // Same document: no full reload between pages.
  expect(
    await page.evaluate(() => (window as unknown as { stay?: number }).stay),
  ).toBe(1);
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();

  // Unsaved form + browser back: the in-app question, not a silent loss.
  await page.goto(`/groups/${groupId}`);
  await page
    .getByRole("main")
    .getByRole("link", { name: "Add expense" })
    .click();
  await page.getByLabel("Title").fill("Half done");
  // Browser back with unsaved changes gets the browser's leave prompt.
  const prompt = page.waitForEvent("dialog");
  void page.goBack().catch(() => {});
  const d = await prompt;
  expect(d.type()).toBe("beforeunload");
  await d.accept();
  await expect(page).toHaveURL(new RegExp(`/groups/${groupId}$`));
});

test("page swaps are instant: no fade and no size morph of the content", async ({
  as,
}) => {
  const ana = await as("Ana");
  await seedGroup(ana, [], "Maple St");
  const page = await ana.page();
  await page.goto("/");
  await page.evaluate(() => {
    const w = window as unknown as { widths: number[]; anims: string[] };
    w.widths = [];
    w.anims = [];
    const tick = () => {
      w.widths.push(
        document.querySelector("main")!.getBoundingClientRect().width,
      );
      // Any running view-transition animation (fade or morph) with a real duration.
      for (const a of document.getAnimations()) {
        const pseudo = (a.effect as KeyframeEffect | null)?.pseudoElement ?? "";
        const t = a.effect?.getComputedTiming();
        if (pseudo.startsWith("::view-transition") && Number(t?.duration) > 0)
          w.anims.push(pseudo);
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Groups", exact: true })
    .click();
  await expect(page).toHaveURL(/\/groups$/);
  await page.waitForTimeout(400);
  const { widths, anims } = await page.evaluate(() => {
    const w = window as unknown as { widths: number[]; anims: string[] };
    return { widths: w.widths, anims: w.anims };
  });
  expect(anims).toEqual([]);
  expect(new Set(widths).size).toBe(1);
});
