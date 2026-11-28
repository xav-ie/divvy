import type { Month } from "../domain/recurring.ts";
import type { Cents, MemberId } from "../domain/types.ts";
import type { Db } from "./connection.ts";
import { all, insertedId, one, run } from "./rows.ts";

/** A repeating bill: a template a person turns into an expense each month. */
export interface Recurring {
  id: number;
  groupId: number;
  title: string;
  dayOfMonth: number;
  /** The usual amount: what the form starts from, updated each time it's added. */
  amountCents: Cents;
  /** member id -> weight. */
  split: Record<MemberId, number>;
  payerMemberId: MemberId;
  /** First `YYYY-MM` that can be due; null means only the current month. */
  startsMonth: string | null;
  /** Latest due `YYYY-MM` whose payer was sent a reminder push. */
  remindedMonth: string | null;
  paused: boolean;
  /** User id of the creator. */
  createdBy: number;
}

export type RecurringWrite = Omit<
  Recurring,
  "id" | "startsMonth" | "remindedMonth" | "createdBy"
>;

type Row = Omit<Recurring, "split" | "paused"> & {
  split: string;
  paused: number;
};

const SELECT = `SELECT id, group_id AS groupId, title, day_of_month AS dayOfMonth, amount_cents AS amountCents, split,
  payer_member AS payerMemberId, starts_month AS startsMonth, reminded_month AS remindedMonth, paused,
  created_by AS createdBy FROM recurring`;

const toRecurring = (r: Row): Recurring => ({
  ...r,
  split: JSON.parse(r.split) as Recurring["split"],
  paused: r.paused === 1,
});

export function insertRecurring(
  db: Db,
  r: RecurringWrite,
  createdBy: number,
  startsMonth: Month,
): number {
  return insertedId(
    run(
      db,
      `INSERT INTO recurring (group_id, title, day_of_month, amount_cents, split, payer_member, paused, created_by,
         starts_month) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      r.groupId,
      r.title,
      r.dayOfMonth,
      r.amountCents,
      JSON.stringify(r.split),
      r.payerMemberId,
      r.paused ? 1 : 0,
      createdBy,
      startsMonth,
    ),
  );
}

export function updateRecurring(db: Db, id: number, r: RecurringWrite): void {
  run(
    db,
    `UPDATE recurring SET title = ?, day_of_month = ?, amount_cents = ?, split = ?, payer_member = ?, paused = ?
     WHERE id = ?`,
    r.title,
    r.dayOfMonth,
    r.amountCents,
    JSON.stringify(r.split),
    r.payerMemberId,
    r.paused ? 1 : 0,
    id,
  );
}

/** The usual amount becomes what was last added. */
export function setAmount(db: Db, id: number, cents: Cents): void {
  run(db, "UPDATE recurring SET amount_cents = ? WHERE id = ?", cents, id);
}

/** Nothing before `month` can be due any more (keeps a later first month). */
export function startFrom(db: Db, id: number, month: Month): void {
  run(
    db,
    "UPDATE recurring SET starts_month = max(coalesce(starts_month, ''), ?) WHERE id = ?",
    month,
    id,
  );
}

export function setReminded(db: Db, id: number, month: Month): void {
  run(db, "UPDATE recurring SET reminded_month = ? WHERE id = ?", month, id);
}

/** Record `month` as skipped; false when it already was. */
export function insertSkip(
  db: Db,
  id: number,
  month: Month,
  userId: number,
): boolean {
  const r = run(
    db,
    "INSERT OR IGNORE INTO recurring_skips (recurring_id, month, skipped_by) VALUES (?, ?, ?)",
    id,
    month,
    userId,
  );
  return Number(r.changes) === 1;
}

/**
 * Per template, the months somebody handled: skipped, or added as an
 * expense that isn't deleted. Deleting that expense makes its month due again.
 */
export function handledMonths(db: Db): Map<number, Set<Month>> {
  const rows = all<{ id: number; month: Month }>(
    db,
    `SELECT recurring_id AS id, month FROM recurring_skips
     UNION SELECT recurring_id, recurring_month FROM expenses
      WHERE recurring_id IS NOT NULL AND recurring_month IS NOT NULL AND deleted_at IS NULL`,
  );
  const out = new Map<number, Set<Month>>();
  for (const r of rows) {
    const set = out.get(r.id) ?? new Set<Month>();
    set.add(r.month);
    out.set(r.id, set);
  }
  return out;
}

export function deleteRecurring(db: Db, id: number): void {
  run(db, "DELETE FROM recurring WHERE id = ?", id);
}

export function getRecurring(db: Db, id: number): Recurring | undefined {
  const r = one<Row>(db, `${SELECT} WHERE id = ?`, id);
  return r && toRecurring(r);
}

/** One group's templates, or every group's when `groupId` is omitted; by day then title. */
export function listRecurring(db: Db, groupId?: number): Recurring[] {
  const rows =
    groupId === undefined
      ? all<Row>(db, `${SELECT} ORDER BY day_of_month, title, id`)
      : all<Row>(
          db,
          `${SELECT} WHERE group_id = ? ORDER BY day_of_month, title, id`,
          groupId,
        );
  return rows.map(toRecurring);
}
