/**
 * The header's back button and breadcrumb go where you came from
 * (domain/back.ts). Layout.astro renders the page's fixed trail, which stays
 * on a cold load; this rewrites both from the tab's history once the page is
 * in place, and remembers the page so the next one can name it.
 */
import { backTrail, type Crumb, type Visit } from "../domain/back.ts";

/** sessionStorage: each page's short name and trail, by path and query. */
const VISITS_KEY = "divvy:visits";
/** How many pages are kept; the oldest go first. */
const VISITS_MAX = 100;

const here = () => location.pathname + location.search;

function visits(): Record<string, Visit> {
  try {
    return JSON.parse(sessionStorage.getItem(VISITS_KEY) ?? "{}");
  } catch {
    return {};
  }
}

function remember(visit: Visit): void {
  const all = visits();
  delete all[here()];
  all[here()] = visit;
  const keys = Object.keys(all);
  for (const key of keys.slice(0, Math.max(0, keys.length - VISITS_MAX)))
    delete all[key];
  try {
    sessionStorage.setItem(VISITS_KEY, JSON.stringify(all));
  } catch {
    // Storage full or blocked: back keeps to the fixed trail.
  }
}

/** Set once a client-side swap has happened, after which document.referrer is stale. */
let swapped = false;

/** The page before this one in the tab's history, when it is divvy's own. */
function previous(): string | undefined {
  const nav = window.navigation;
  let url: string | null | undefined;
  if (nav?.currentEntry) {
    // entries() lists only this origin's run of history around this page.
    const i = nav.currentEntry.index;
    url = i > 0 ? nav.entries()[i - 1]?.url : undefined;
  } else if (!swapped && history.length > 1) url = document.referrer;
  if (!url) return undefined;
  const from = new URL(url);
  if (from.origin !== location.origin) return undefined;
  const path = from.pathname + from.search;
  return path === here() ? undefined : path;
}

/** A plain click on a link marked data-history steps back instead of adding a page. */
function stepBack(e: MouseEvent): void {
  const a = e.currentTarget as HTMLAnchorElement;
  // An unsaved-changes guard that took the click (ui.tsx) asks first.
  if (e.defaultPrevented || !a.hasAttribute("data-history")) return;
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
    return;
  e.preventDefault();
  history.back();
}

/** Point the phone back button and the breadcrumb at `crumbs`; `fromHistory` when the last one is the page before. */
function showTrail(crumbs: readonly Crumb[], fromHistory: boolean): void {
  const parent = crumbs.at(-1)!;
  const back = document.querySelector<HTMLAnchorElement>("header a[data-back]");
  if (back) {
    back.href = parent.href;
    back.setAttribute("aria-label", `Back to ${parent.label}`);
    back.querySelector("span")!.textContent = parent.label;
    back.toggleAttribute("data-history", fromHistory);
    back.addEventListener("click", stepBack);
  }
  const ol = document.querySelector<HTMLOListElement>("header ol[data-trail]");
  const steps = ol?.querySelectorAll("li:not([aria-current])");
  if (!ol || !steps?.length) return;
  const template = steps[0]!;
  for (const li of steps) li.remove();
  const current = ol.querySelector("li[aria-current]");
  crumbs.forEach((c, i) => {
    const li = template.cloneNode(true) as HTMLLIElement;
    const a = li.querySelector("a")!;
    a.href = c.href;
    a.title = c.label;
    a.textContent = c.label;
    a.toggleAttribute("data-history", fromHistory && i === crumbs.length - 1);
    a.addEventListener("click", stepBack);
    ol.insertBefore(li, current);
  });
}

/** The page's fixed trail as Layout.astro rendered it, and its short name. */
function rendered(): Visit | undefined {
  const ol = document.querySelector("header ol[data-trail]");
  if (ol) {
    const crumbs = [
      ...ol.querySelectorAll<HTMLAnchorElement>("li:not([aria-current]) a"),
    ].map((a) => ({ href: a.getAttribute("href")!, label: a.title }));
    const label = ol.querySelector("li[aria-current]")?.getAttribute("title");
    return label ? { label, crumbs } : undefined;
  }
  const label = document.querySelector("header h1")?.getAttribute("title");
  return label ? { label, crumbs: [] } : undefined;
}

function startPage(): void {
  const page = rendered();
  if (!page) return;
  const trail = backTrail(page.crumbs, here(), previous(), visits());
  if (page.crumbs.length) showTrail(trail.crumbs, trail.history);
  remember({ label: page.label, crumbs: trail.crumbs });
}

/** Once, from the layout: this page now and every page swapped in after it. */
export function startNav(): void {
  startPage();
  // After the new page is in place and in history, before it is shown.
  document.addEventListener("astro:after-swap", () => {
    swapped = true;
    startPage();
  });
}
