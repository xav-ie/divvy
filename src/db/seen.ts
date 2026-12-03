import type { Db } from "./connection.ts";
import { all, run } from "./rows.ts";

export type SeenEvent = "delivered" | "opened" | "viewed";

export interface SeenRow {
  memberId: number;
  deliveredAt: string | null;
  openedAt: string | null;
  viewedAt: string | null;
}

/** Note that `memberId` reached this point with the expense; keeps the first time. */
export function markSeen(
  db: Db,
  expenseId: number,
  memberId: number,
  event: SeenEvent,
  at = new Date().toISOString(),
): void {
  const column = `${event}_at`;
  run(
    db,
    `INSERT INTO expense_seen (expense_id, member_id, ${column})
     VALUES (?, ?, ?)
     ON CONFLICT (expense_id, member_id) DO UPDATE SET ${column} = coalesce(${column}, excluded.${column})`,
    expenseId,
    memberId,
    at,
  );
}

export function seenFor(db: Db, expenseId: number): SeenRow[] {
  return all<SeenRow>(
    db,
    `SELECT member_id AS memberId, delivered_at AS deliveredAt, opened_at AS openedAt, viewed_at AS viewedAt
       FROM expense_seen WHERE expense_id = ?`,
    expenseId,
  );
}
