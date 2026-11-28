import { expect, hydrated, seedExpense, seedGroup, test } from "./fixtures.ts";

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
    // A navigation state, not a button.
    await expect(link).not.toHaveClass(/\bbtn\b/);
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
      await expect(page.locator("main > p.headline").first()).toHaveText(label);
    await expect(
      page.getByRole("navigation", { name: "Breadcrumb" }),
    ).toHaveCount(0);
    await expect(page.getByRole("link", { name: /^Back to/ })).toHaveCount(0);
  }
});

test("Add expense floats over Home, Groups, Activity and a group, never over content", async ({
  as,
}, info) => {
  const desktop = info.project.name === "desktop";
  const ana = await as("Ana");
  const groupId = await seedGroup(ana, [], "Maple St");
  for (let i = 0; i < 12; i++)
    await seedExpense(ana, groupId, `Snack ${i}`, 100 + i, ana, [ana]);
  const page = await ana.page();
  const nav = page.getByRole("navigation", { name: "Main" });
  const fab = nav.getByRole("link", { name: "Add expense" });
  const home = nav.getByRole("link", { name: "Home", exact: true });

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
    if (desktop) {
      // At the top of the drawer, label shown, above the destinations.
      await expect(fab).toContainText("Add expense");
      expect(f.y + f.height).toBeLessThanOrEqual((await home.boundingBox())!.y);
      continue;
    }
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

test("a bar on phones, a rail from 600px, a drawer with every group from 1200px", async ({
  as,
}, info) => {
  test.skip(info.project.name !== "desktop", "sets its own window sizes");
  const ana = await as("Ana");
  const maple = await seedGroup(ana, [], "Maple St");
  await seedGroup(ana, [], "Trip");
  const page = await ana.page();
  const nav = page.getByRole("navigation", { name: "Main" });
  const fab = nav.getByRole("link", { name: "Add expense" });
  const trip = nav.getByRole("link", { name: "Trip" });
  const main = page.getByRole("main");
  const bar = page.locator("header > div").first();

  // Drawer: down the whole left side, each group under Groups by emoji and name.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/groups/${maple}`);
  const drawer = (await nav.boundingBox())!;
  expect(drawer.x).toBe(0);
  expect(drawer.height).toBe(900);
  expect(drawer.width).toBeGreaterThan(200);
  const here = nav.getByRole("link", { name: "Maple St" });
  await expect(here).toContainText("🏠");
  await expect(here).toHaveAttribute("aria-current", "page");
  await expect(
    nav.getByRole("link", { name: "Groups", exact: true }),
  ).toHaveAttribute("data-state", "inside");
  // Content sits beside it, wider than on phones, its edges in line with the header's.
  const m = (await main.boundingBox())!;
  const b = (await bar.boundingBox())!;
  expect(m.x).toBeGreaterThanOrEqual(drawer.width);
  expect(m.width).toBeGreaterThan(44 * 16);
  expect(Math.abs(m.x - b.x)).toBeLessThan(1);
  expect(Math.abs(m.width - b.width)).toBeLessThan(1);
  // One click switches group.
  await trip.click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("🏠 Trip");
  await expect(trip).toHaveAttribute("aria-current", "page");

  // Home in two columns: balances on the left, activity on the right.
  await page.goto("/");
  const left = (await page.getByTestId("overall").boundingBox())!;
  const right = (await page
    .getByRole("heading", { name: "Recent activity" })
    .boundingBox())!;
  expect(right.x).toBeGreaterThanOrEqual(left.x + left.width);
  expect(Math.abs(right.y - left.y)).toBeLessThan(48);

  // Rail: narrow, the FAB at its top as an icon, no group list.
  await page.setViewportSize({ width: 900, height: 800 });
  await page.goto("/groups");
  const rail = (await nav.boundingBox())!;
  expect(rail.x).toBe(0);
  expect(rail.height).toBe(800);
  expect(rail.width).toBeLessThanOrEqual(96);
  await expect(trip).toBeHidden();
  const f = (await fab.boundingBox())!;
  expect(f.width).toBeGreaterThanOrEqual(56);
  expect(f.x + f.width).toBeLessThanOrEqual(rail.width);
  expect(f.y + f.height).toBeLessThanOrEqual(
    (await nav.getByRole("link", { name: "Home", exact: true }).boundingBox())!
      .y,
  );
  const r = (await main.boundingBox())!;
  expect(r.x).toBeGreaterThanOrEqual(rail.width);
  expect(r.width).toBeLessThanOrEqual(44 * 16);

  // Phones: the bar along the bottom.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/groups");
  const phone = (await nav.boundingBox())!;
  expect(phone.y + phone.height).toBe(844);
  expect(phone.width).toBeGreaterThan(360);
  await expect(trip).toBeHidden();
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

  // Activity is a tab you browse from too: a payment opened there goes back to it.
  const pay = await ben.api.post(`/api/groups/${groupId}/payments`, {
    data: {
      fromMember: ben.memberId,
      toMember: ana.memberId,
      cents: 1000,
      date: "2026-10-03",
      note: "",
    },
  });
  expect(pay.ok(), await pay.text()).toBe(true);
  const paymentId = ((await pay.json()) as { id: number }).id;
  await page.goto("/activity");
  await page.getByRole("link", { name: /Ben paid you \$10\.00/ }).click();
  await expect(page).toHaveURL(new RegExp(`/payments/${paymentId}$`));
  if (desktop)
    await page
      .getByRole("navigation", { name: "Breadcrumb" })
      .getByRole("link", { name: "Activity" })
      .click();
  else await page.getByRole("link", { name: "Back to Activity" }).click();
  await expect(page).toHaveURL(/\/activity$/);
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
    page
      .getByRole("banner")
      .getByRole("link", { name: /Maple St/ })
      .filter({ visible: true }),
  ).toHaveCount(1);
});

test("a group's tabs are Expenses, Balances, Repeating and Members; wide screens show balances beside the list", async ({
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
    "Repeating",
    "Members",
  ]);
  for (const name of ["Expenses", "Balances", "Repeating", "Members"]) {
    if (name !== "Expenses")
      await tabs.getByRole("link", { name, exact: true }).click();
    await expect(tabs.locator('[aria-current="page"]')).toHaveText(name);
  }

  // Add expense is the FAB; Settle up is outlined; the rest is in More.
  await page.goto(`/groups/${groupId}`);
  const expenses = page.getByRole("region", { name: "Expenses" });
  await expect(expenses.getByRole("link", { name: "Add expense" })).toHaveCount(
    0,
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
    .getByRole("navigation", { name: "Main" })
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
  // Home is wide and Groups is not, so the width may change, but in one
  // step: no frames in between.
  const changes = widths.filter((w, i) => i > 0 && w !== widths[i - 1]);
  expect(changes.length).toBeLessThanOrEqual(1);
});

test("Skip to content comes first, shows on focus and lands on the page", async ({
  as,
}) => {
  const ana = await as("Ana");
  const groupId = await seedGroup(ana, []);
  const page = await ana.page();
  await page.goto("/groups");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).not.toBeInViewport();
  await page.keyboard.press("Tab");
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press("Enter");
  await expect(page.locator("main#main")).toBeFocused();
  await expect(page).toHaveURL(/\/groups#main$/);

  // On a form with unsaved changes it jumps without asking to leave.
  await page.goto(`/groups/${groupId}/expenses/new`);
  await hydrated(page);
  await page.getByLabel("Title").fill("Half done");
  await skip.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("main#main")).toBeFocused();
  await expect(
    page.getByRole("alertdialog", { name: "Leave without saving?" }),
  ).toHaveCount(0);
  await expect(page.getByLabel("Title")).toHaveValue("Half done");
});
