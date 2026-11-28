/** One step of a page's breadcrumb trail. */
export interface Crumb {
  href: string;
  label: string;
}

/** What a page leaves behind for the next one: its short name and the trail it showed. */
export interface Visit {
  label: string;
  crumbs: Crumb[];
}

/** The trail a sub-page shows, whose last step is where its back button goes. */
export interface Trail {
  crumbs: Crumb[];
  /** The back button and last crumb go back in history rather than follow the link. */
  history: boolean;
}

/** A path without its query, fragment or trailing slash. */
const bare = (path: string): string =>
  path.split(/[?#]/)[0]!.replace(/(.)\/+$/, "$1");

/** A path and query without the fragment, as history and visits are keyed. */
const page = (href: string): string => href.split("#")[0]!;

/**
 * Pages you browse from, which back returns to: the four tabs, a group, a
 * person's drill-down, an expense and a payment. A form you passed through (add or edit
 * an expense, settle up, a recurring bill) is not where you came from, so back
 * from the page a save lands on goes to that page's fixed parent.
 */
export function browsedFrom(path: string): boolean {
  const p = bare(path);
  return (
    ["/", "/groups", "/activity", "/profile"].includes(p) ||
    /^\/(groups|people|payments)\/[^/]+$/.test(p) ||
    /^\/expenses\/(?!new$)[^/]+$/.test(p)
  );
}

/**
 * Back goes where you came from: when the page before this one in the tab's
 * history (`previous`, a path and query) is one you browse from, the trail is
 * that page's own trail followed by that page, named as it remembered itself
 * (`visits`, by path and query). Otherwise, and on a cold load, it is the
 * page's fixed trail. A trail that passes through this page ends just before
 * it, so going round in a loop never repeats a page; a page with no fixed
 * trail (a tab) has no back at all.
 */
export function backTrail(
  fixed: readonly Crumb[],
  here: string,
  previous: string | undefined,
  visits: Readonly<Record<string, Visit>>,
): Trail {
  const stay = { crumbs: [...fixed], history: false };
  if (!fixed.length || previous === undefined || !browsedFrom(previous))
    return stay;
  const visit = visits[previous];
  if (!visit)
    return { ...stay, history: page(fixed.at(-1)!.href) === previous };
  const crumbs = [...visit.crumbs, { href: previous, label: visit.label }];
  const loop = crumbs.findIndex((c) => bare(c.href) === bare(here));
  if (loop === -1) return { crumbs, history: true };
  return loop === 0 ? stay : { crumbs: crumbs.slice(0, loop), history: false };
}
