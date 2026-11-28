import type { LocalDate } from "./types.ts";

/** `YYYY-MM`. */
export type Month = string;

/** Today on the server's local calendar. */
export function todayLocal(now = new Date()): LocalDate {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export const monthOf = (date: LocalDate): Month => date.slice(0, 7);

/** The bill's date in `month`: its day of month (1..28 always exists). */
export const dueDate = (month: Month, dayOfMonth: number): LocalDate =>
  `${month}-${String(dayOfMonth).padStart(2, "0")}`;

/** The month after `month`. */
function nextMonth(month: Month): Month {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}

/** "March 2026". */
export const monthName = (month: Month) =>
  new Date(
    Number(month.slice(0, 4)),
    Number(month.slice(5, 7)) - 1,
    1,
  ).toLocaleString("en-US", { month: "long", year: "numeric" });

/** "Add it": the group's expense form, prefilled from the bill for `month`. */
export const addDueHref = (b: {
  groupId: number;
  recurringId: number;
  month: Month;
}) =>
  `/groups/${b.groupId}/expenses/new?recurring=${b.recurringId}&month=${b.month}`;

interface Template {
  dayOfMonth: number;
  /** The first month that can be due; null means only the current one. */
  startsMonth: Month | null;
  paused: boolean;
}

/**
 * The months a repeating bill is due on `today`, oldest first: every month
 * from its first through today's whose day has come and that nobody handled
 * (added as an expense or skipped). Due months never expire. Paused: none.
 */
export function dueMonths(
  t: Template,
  handled: ReadonlySet<Month>,
  today: LocalDate,
): Month[] {
  if (t.paused) return [];
  const out: Month[] = [];
  const last = monthOf(today);
  for (let m = t.startsMonth ?? last; m <= last; m = nextMonth(m))
    if (dueDate(m, t.dayOfMonth) <= today && !handled.has(m)) out.push(m);
  return out;
}

/** The next date after `today` it comes due: this month's day if still ahead and unhandled, else next month's. */
export function nextDueDate(
  t: Template,
  handled: ReadonlySet<Month>,
  today: LocalDate,
): LocalDate {
  let m = monthOf(today);
  if (t.startsMonth && t.startsMonth > m) m = t.startsMonth;
  while (dueDate(m, t.dayOfMonth) <= today || handled.has(m)) m = nextMonth(m);
  return dueDate(m, t.dayOfMonth);
}
