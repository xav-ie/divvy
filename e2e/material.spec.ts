import { expect, hydrated, seedExpense, seedGroup, test } from "./fixtures.ts";

test("colors come from the generated Material 3 roles, light and dark", async ({
  as,
}) => {
  const ana = await as("Ana");
  const page = await ana.page();
  await page.goto("/");
  const role = (name: string) =>
    page.evaluate(
      (n) =>
        getComputedStyle(document.documentElement).getPropertyValue(n).trim(),
      name,
    );
  for (const [scheme, surface, primary] of [
    ["light", "rgb(246, 250, 247)", "#256a59"],
    ["dark", "rgb(10, 15, 13)", "#9ed1c0"],
  ] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await expect(page.locator("body")).toHaveCSS("background-color", surface);
    expect(await role("--accent")).toBe(primary);
  }
});

test("buttons are pills with a state layer; FAB, row and confirm styles", async ({
  as,
}) => {
  const [ana, ben] = await Promise.all([as("Ana"), as("Ben")]);
  const groupId = await seedGroup(ana, [ben]);
  const id = await seedExpense(ana, groupId, "Lamp", 4000, ana, [ana, ben]);
  const page = await ana.page();

  await page.goto(`/groups/${groupId}`);
  const settle = page
    .getByRole("region", { name: "Expenses" })
    .getByRole("link", { name: "Settle up", exact: true });
  await expect(settle).toHaveClass(/\bbtn-secondary\b/);
  await expect(settle).toHaveCSS("border-top-left-radius", "9999px");
  const layer = (el: Element) => {
    const s = getComputedStyle(el, "::before");
    return { content: s.content, opacity: s.opacity };
  };
  expect(await settle.evaluate(layer)).toEqual({ content: '""', opacity: "0" });
  await settle.hover();
  await expect
    .poll(async () => (await settle.evaluate(layer)).opacity)
    .toBe("0.08");

  const fab = page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Add expense" });
  await expect(fab).toHaveCSS("border-top-left-radius", "16px");
  await expect(fab).not.toHaveCSS("box-shadow", "none");
  await expect(fab).toHaveCSS("min-height", "56px");

  // Settle up beside a balance row is tonal.
  await page.goto(`/groups/${groupId}?tab=balances`);
  await expect(
    page.getByRole("link", { name: "Settle up: Ben owes you $20.00" }),
  ).toHaveClass(/\bbtn-tonal\b/);

  // Delete is outlined error; its confirm step is filled error.
  await page.goto(`/expenses/${id}`);
  const del = page.getByRole("button", { name: "Delete expense" });
  await expect(del).toHaveClass(/\bbtn-danger\b/);
  await del.click();
  await expect(
    page
      .getByRole("group", { name: /Delete "Lamp"/ })
      .getByRole("button", { name: "Delete expense" }),
  ).toHaveClass(/\bbtn-danger-filled\b/);
});

test("outlined fields, filter chips, cards, list rows and skeletons", async ({
  as,
}) => {
  const [ana, ben] = await Promise.all([as("Ana"), as("Ben")]);
  const groupId = await seedGroup(ana, [ben]);
  await seedExpense(ana, groupId, "Lamp", 4000, ana, [ana, ben]);
  const page = await ana.page();

  // Home: the balances card is elevated, its rows have a state layer.
  await page.goto("/");
  const balances = page.getByRole("region", { name: "Balances" });
  await expect(balances.locator(".card")).not.toHaveCSS("box-shadow", "none");
  const row = balances.locator(".row-link").first();
  const layer = (el: Element) => getComputedStyle(el, "::before").opacity;
  expect(await row.evaluate(layer)).toBe("0");
  await row.hover();
  await expect.poll(() => row.evaluate(layer)).toBe("0.08");

  // Skeletons shimmer, and hold still under reduced motion.
  const shimmer = () =>
    page.evaluate(() => {
      const el = document.createElement("div");
      el.className = "skeleton";
      document.body.appendChild(el);
      const name = getComputedStyle(el).animationName;
      el.remove();
      return name;
    });
  expect(await shimmer()).toBe("skeleton-shimmer");
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await shimmer()).toBe("none");
  await page.emulateMedia({ reducedMotion: "no-preference" });

  await page.goto(`/groups/${groupId}/expenses/new`);
  await hydrated(page);
  const title = page.getByLabel("Title");
  await expect(title).toHaveCSS("border-top-left-radius", "4px");
  await title.focus();
  await expect(title).not.toHaveCSS("box-shadow", "none");

  // A selected chip without an avatar leads with a check; one with an
  // avatar keeps the avatar.
  const check = "svg.chip-check.lucide-check";
  const equally = page.getByRole("radio", { name: "Equally" }).first();
  await expect(equally).toHaveAttribute("aria-checked", "true");
  await expect(equally.locator(check)).toHaveCount(1);
  const payer = page
    .getByRole("radiogroup", { name: "Paid by" })
    .getByRole("radio", { checked: true });
  await expect(payer.locator(check)).toHaveCount(0);
  const visual = await equally.evaluate((el) => {
    const s = getComputedStyle(el, "::before");
    return { top: s.top, radius: s.borderTopLeftRadius };
  });
  expect(visual).toEqual({ top: "6px", radius: "8px" });
  // An unselected chip's edge is the outline role (3:1 on every surface).
  const percent = page.getByRole("radio", { name: "By %" }).first();
  expect(
    await percent.evaluate((el) => {
      const probe = document.createElement("i");
      probe.style.color = "var(--outline)";
      document.body.appendChild(probe);
      const outline = getComputedStyle(probe).color;
      probe.remove();
      return getComputedStyle(el, "::before").borderTopColor === outline;
    }),
  ).toBe(true);
  expect((await equally.boundingBox())!.height).toBeGreaterThanOrEqual(44);
});

test("one M3 switch: 52x32 track, the handle grows and shows a check when on", async ({
  as,
}) => {
  const [ana, ben] = await Promise.all([as("Ana"), as("Ben")]);
  const groupId = await seedGroup(ana, [ben]);
  await seedExpense(ana, groupId, "Lamp", 4000, ana, [ana, ben]);
  let page = await ana.page();
  await page.goto(`/groups/${groupId}/expenses/new`);
  await hydrated(page);
  const itemize = page.getByRole("switch", { name: "Itemize" });
  const track = page.locator(".switch").filter({ has: itemize });
  const handle = track.locator(".switch-handle");
  const box = (await track.boundingBox())!;
  expect([box.width, box.height]).toEqual([52, 32]);
  expect((await itemize.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await expect(handle).toHaveCSS("width", "16px");
  await itemize.click();
  await expect(itemize).toBeChecked();
  await expect(handle).toHaveCSS("width", "24px");
  await expect(handle).toHaveCSS("left", "36px");
  await expect(handle.locator("svg.switch-check.lucide-check")).toHaveCSS(
    "opacity",
    "1",
  );

  // Profile's notification switches and the group's Simplify are the same.
  // A fresh page: the form above has changes, so leaving it would ask.
  page = await page.context().newPage();
  await page.goto("/profile");
  await expect(
    page.locator(".switch").filter({
      has: page.getByRole("switch", { name: /Notifications on this device/ }),
    }),
  ).toHaveCount(1);
  await page.goto(`/groups/${groupId}?tab=balances`);
  await expect(
    page.locator(".switch").filter({
      has: page.getByRole("switch", { name: /Simplify/ }),
    }),
  ).toHaveCount(1);
});

test("snackbar, dialog, docked toolbar and top app bar", async ({ as }) => {
  const [ana, ben] = await Promise.all([as("Ana"), as("Ben")]);
  const groupId = await seedGroup(ana, [ben]);
  await seedExpense(ana, groupId, "Lamp", 4000, ana, [ana, ben]);
  const page = await ana.page();
  await page.emulateMedia({ colorScheme: "light" });
  const surface = "rgb(246, 250, 247)";
  const container = "rgb(232, 240, 235)";

  // Snackbar: inverse surface, 4px corners.
  await page.goto(`/groups/${groupId}?tab=balances`);
  await hydrated(page);
  await page.getByRole("switch", { name: /Simplify/ }).check();
  const snackbar = page.locator("#toasts").getByRole("status");
  await expect(snackbar).toHaveText("Simplify is on for this group");
  await expect(snackbar).toHaveCSS("background-color", "rgb(10, 15, 13)");
  await expect(snackbar).toHaveCSS("border-top-left-radius", "4px");

  // The form's Save bar is a docked toolbar; the top app bar takes a
  // container tone once the page scrolls under it.
  await page.goto(`/groups/${groupId}/expenses/new`);
  await hydrated(page);
  const toolbar = page.locator(".docked-toolbar");
  await expect(toolbar).toHaveCSS("background-color", container);
  await expect(toolbar).toHaveCSS("border-top-width", "0px");
  const header = page.getByRole("banner");
  await expect(header).toHaveCSS("background-color", surface);
  await expect(header).toHaveCSS("border-bottom-width", "0px");
  await page.evaluate(() => {
    document.body.style.minHeight = "4000px";
    scrollTo(0, 300);
  });
  await expect(header).toHaveCSS("background-color", container);
  await page.evaluate(() => scrollTo(0, 0));
  await expect(header).toHaveCSS("background-color", surface);

  // Leaving unsaved: an M3 dialog over a 32% scrim, text button actions.
  await page.getByLabel("Title").fill("Half done");
  await page
    .getByRole("banner")
    .getByRole("link", { name: /Flat/ })
    .filter({ visible: true })
    .click();
  const dialog = page.getByRole("alertdialog", {
    name: "Leave without saving?",
  });
  await expect(dialog).toHaveCSS("border-top-left-radius", "28px");
  await expect(dialog.locator("..")).toHaveCSS(
    "background-color",
    "rgba(0, 0, 0, 0.32)",
  );
  for (const name of ["Keep editing", "Discard"])
    await expect(dialog.getByRole("button", { name })).toHaveClass(
      /\bbtn-ghost\b/,
    );
});

test("navigation bar, FAB collapse, rail and drawer, content widths", async ({
  as,
}) => {
  const [ana, ben] = await Promise.all([as("Ana"), as("Ben")]);
  const groupId = await seedGroup(ana, [ben]);
  const id = await seedExpense(ana, groupId, "Lamp", 4000, ana, [ana, ben]);
  const page = await ana.page();
  const nav = page.getByRole("navigation", { name: "Main" });
  const home = nav.getByRole("link", { name: "Home", exact: true });

  // Phones: the bar is the surface container; Home's indicator pill shows.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await expect(nav).toHaveCSS("background-color", "rgb(232, 240, 235)");
  await expect
    .poll(() =>
      home
        .locator(".nav-indicator")
        .evaluate((el) => getComputedStyle(el, "::before").opacity),
    )
    .toBe("1");
  // The FAB shrinks to its icon scrolling down and grows back scrolling up.
  const fab = nav.getByRole("link", { name: "Add expense" });
  const label = fab.locator(".fab-label");
  await page.evaluate(() => {
    document.body.style.minHeight = "4000px";
    scrollTo(0, 600);
  });
  await expect(page.locator("html")).toHaveAttribute("data-scroll", "down");
  await expect(label).toHaveCSS("max-width", "0px");
  await page.evaluate(() => scrollTo(0, 200));
  await expect(page.locator("html")).not.toHaveAttribute("data-scroll");
  await expect(label).not.toHaveCSS("max-width", "0px");

  for (const width of [900, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    // Destinations sit at the same height with and without the FAB.
    await page.goto("/");
    const withFab = (await home.boundingBox())!.y;
    await page.goto(`/expenses/${id}`);
    expect((await home.boundingBox())!.y).toBe(withFab);
  }

  // Drawer: an expense marks its group; single column pages stay 44rem
  // while Home, a group and Activity use the width.
  await expect(nav.getByRole("link", { name: "Flat" })).toHaveAttribute(
    "data-state",
    "inside",
  );
  const main = page.getByRole("main");
  for (const [url, wide] of [
    ["/", true],
    [`/groups/${groupId}`, true],
    ["/activity", true],
    [`/expenses/${id}`, false],
    ["/profile", false],
  ] as const) {
    await page.goto(url);
    const w = (await main.boundingBox())!.width;
    if (wide) expect(w).toBeGreaterThan(44 * 16);
    else expect(w).toBeLessThanOrEqual(44 * 16);
  }
});

test("a group's sections are M3 primary tabs with an indicator under the current label", async ({
  as,
}) => {
  const ana = await as("Ana");
  const groupId = await seedGroup(ana, []);
  const page = await ana.page();
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto(`/groups/${groupId}?tab=balances`);
  const tabs = page.getByRole("navigation", { name: "Group sections" });
  const current = tabs.locator('[aria-current="page"]');
  await expect(current).toHaveText("Balances");
  await expect(current).toHaveCSS("color", "rgb(37, 106, 89)");
  const indicator = (el: Element) => {
    const label = el.querySelector(".tab-label")!;
    const s = getComputedStyle(label, "::after");
    const tab = el.getBoundingClientRect();
    const box = label.getBoundingClientRect();
    return {
      content: s.content,
      height: s.height,
      width: s.width,
      labelWidth: `${box.width}px`,
      onBottom: Math.abs(box.bottom - tab.bottom) < 1,
    };
  };
  const on = await current.evaluate(indicator);
  expect(on).toMatchObject({ content: '""', height: "3px", onBottom: true });
  // Sub-pixel widths round differently in the two readings.
  expect(parseFloat(on.width)).toBeCloseTo(parseFloat(on.labelWidth), 1);
  const other = tabs.getByRole("link", { name: "Expenses", exact: true });
  expect((await other.evaluate(indicator)).content).toBe("none");
  expect((await other.boundingBox())!.height).toBeGreaterThanOrEqual(48);
});

test("the M3 type scale: display, headline, title and label", async ({
  as,
}) => {
  const [ana, ben] = await Promise.all([as("Ana"), as("Ben")]);
  const groupId = await seedGroup(ana, [ben]);
  await seedExpense(ana, groupId, "Lamp", 4000, ana, [ana, ben]);
  const page = await ana.page();
  const type = (el: Element) => {
    const s = getComputedStyle(el);
    return {
      family: s.fontFamily.split(",")[0]!.replaceAll('"', ""),
      size: s.fontSize,
      line: s.lineHeight,
      weight: s.fontWeight,
    };
  };

  // Home's sentence: display small, Nunito, strong.
  await page.goto("/");
  expect(await page.getByTestId("overall").evaluate(type)).toEqual({
    family: "Nunito",
    size: "36px",
    line: "44px",
    weight: "750",
  });

  // Page titles: headline small, Nunito, emphasized.
  await page.goto(`/groups/${groupId}?tab=balances`);
  const title = page.getByRole("heading", { level: 1 });
  await title.evaluate((el) => el.classList.remove("medium:sr-only"));
  expect(await title.evaluate(type)).toEqual({
    family: "Nunito",
    size: "24px",
    line: "32px",
    weight: "650",
  });
  // Buttons: label large.
  const settle = page.getByRole("link", { name: /^Settle up:/ }).first();
  expect(await settle.evaluate(type)).toMatchObject({
    size: "14px",
    line: "20px",
    weight: "500",
  });

  // Row titles: title medium.
  await page.goto(`/groups/${groupId}`);
  const row = page
    .getByRole("link", { name: /Lamp/ })
    .locator(".text-title-md");
  expect(await row.evaluate(type)).toMatchObject({
    size: "16px",
    line: "24px",
    weight: "500",
  });
});
