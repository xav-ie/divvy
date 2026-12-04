import type { Expense } from "../db/expenses.ts";
import { getMembers } from "../db/members.ts";
import * as repo from "../db/seen.ts";
import { transaction } from "../db/transaction.ts";
import type { Ctx } from "./context.ts";
import { getExpense, requireExpense, type ExpenseView } from "./expenses.ts";
import {
  notificationStatuses,
  type NotificationStatus,
} from "./notifications.ts";
import { parse } from "./parse.ts";
import { SeenInput } from "./schemas.ts";

/** Where someone on an expense stands with it; times are ISO, null until it happens. */
export interface MemberSeen {
  memberId: number;
  name: string;
  /** They have a device that gets pushes about new expenses. */
  notifications: boolean;
  notificationStatus: NotificationStatus;
  deliveredAt: string | null;
  openedAt: string | null;
  viewedAt: string | null;
}

export interface SeenExpenseView extends ExpenseView {
  /** Everyone with an account and a share or payment on it, except whoever added it. */
  seen: MemberSeen[];
}

/** The expense as the acting user opens it, noting their first view. */
export function viewExpense(ctx: Ctx, expenseId: number): SeenExpenseView {
  const e = getExpense(ctx, expenseId);
  repo.markSeen(ctx.db, e.id, ctx.user.memberId, "viewed");
  return { ...e, seen: expenseSeen(ctx, e) };
}

/**
 * The acting user opened the expense's page, their device got a push for
 * it, or they tapped that push (which means it got there).
 */
export function reportSeen(ctx: Ctx, expenseId: number, input: SeenInput) {
  const { event } = parse(SeenInput, input);
  const e = requireExpense(ctx, expenseId);
  const at = new Date().toISOString();
  transaction(ctx.db, () => {
    if (event === "opened")
      repo.markSeen(ctx.db, e.id, ctx.user.memberId, "delivered", at);
    repo.markSeen(ctx.db, e.id, ctx.user.memberId, event, at);
  });
}

export function expenseSeen(ctx: Ctx, e: Expense): MemberSeen[] {
  const ids = new Set(
    [...Object.keys(e.shares), ...Object.keys(e.payers)].map(Number),
  );
  const people = getMembers(ctx.db, [...ids]).filter(
    (m) => m.userId !== null && m.userId !== e.createdBy,
  );
  const statuses = notificationStatuses(
    ctx.db,
    people.map((m) => m.userId!),
  );
  const seen = new Map(repo.seenFor(ctx.db, e.id).map((r) => [r.memberId, r]));
  return people.map((m) => ({
    memberId: m.id,
    name: m.name,
    notifications: statuses.get(m.userId!)!.status === "on",
    notificationStatus: statuses.get(m.userId!)!,
    deliveredAt: seen.get(m.id)?.deliveredAt ?? null,
    openedAt: seen.get(m.id)?.openedAt ?? null,
    viewedAt: seen.get(m.id)?.viewedAt ?? null,
  }));
}
