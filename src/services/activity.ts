import {
  deletedAtOf,
  getAudit,
  insertAudit,
  listAudit,
  type AuditEntry,
} from "../db/audit.ts";
import { groupsForMember } from "../db/groups.ts";
import {
  getExpense,
  updateExpense,
  type ExpenseWrite,
} from "../db/expenses.ts";
import { getMembers } from "../db/members.ts";
import { getPayment } from "../db/payments.ts";
import { transaction } from "../db/transaction.ts";
import { formatCents } from "../domain/money.ts";
import { requireGroup, restoreDeadline, type Ctx } from "./context.ts";
import { conflict, forbidden, notFound } from "./errors.ts";
import {
  getExpense as expenseView,
  mayEdit as mayEditExpense,
  type ExpenseView,
} from "./expenses.ts";
import { mayEdit as mayEditPayment } from "./payments.ts";
import { parse } from "./parse.ts";
import { id } from "./schemas.ts";

export interface ActivityItem extends AuditEntry {
  /** The acting user is the viewer. */
  actorIsYou: boolean;
  /** Worded for the viewer: "You added "Dinner" ($133.12)", "Ana paid you $300.00". */
  sentence: string;
  /** The expense or payment page it is about, while that still exists; null otherwise. */
  href: string | null;
  /** When this delete left its expense or payment deleted: the last moment it can be restored (ISO). */
  restoreUntil: string | null;
  /** The viewer may restore it now, through `/api/{expenses,payments}/[id]/restore`. */
  restorable: boolean;
  /** An expense edit the viewer may undo now, through `/api/audit/[id]/undo`. */
  undoable: boolean;
}

/** Which page an entry opens: attachments live on their expense. */
function targetOf(a: AuditEntry): "expense" | "payment" | null {
  if (a.entity === "payment") return "payment";
  if (a.entity === "expense" || a.entity === "attachment") return "expense";
  return null;
}

/** Whoever could edit or delete it may restore it or undo its edits. */
function mayChange(ctx: Ctx, target: "expense" | "payment", id: number) {
  if (target === "expense") {
    const e = getExpense(ctx.db, id, true);
    return e !== undefined && mayEditExpense(ctx, e);
  }
  const p = getPayment(ctx.db, id, true);
  return p !== undefined && mayEditPayment(ctx, p);
}

/**
 * Recent changes, newest first: one group, or every group the acting user is
 * in. `before` (an entry id) gives the page after that entry; `deleted` only
 * the deletes of expenses and payments that are still deleted.
 */
export function listActivity(
  ctx: Ctx,
  opts: {
    groupId?: number;
    limit?: number;
    before?: number;
    deleted?: boolean;
  } = {},
): ActivityItem[] {
  const groupIds =
    opts.groupId === undefined
      ? groupsForMember(ctx.db, ctx.user.memberId).map((g) => g.id)
      : [requireGroup(ctx, parse(id, opts.groupId)).id];
  const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
  const entries = listAudit(ctx.db, groupIds, {
    limit,
    before: opts.before === undefined ? undefined : parse(id, opts.before),
    deleted: opts.deleted,
  });
  const ids = entries.flatMap((a) =>
    [a.data?.fromMember, a.data?.toMember].filter((m) => m !== undefined),
  );
  const names = new Map(getMembers(ctx.db, ids).map((m) => [m.id, m.name]));
  const states = {
    expense: deletedAtOf(ctx.db, "expense", idsOf(entries, "expense")),
    payment: deletedAtOf(ctx.db, "payment", idsOf(entries, "payment")),
  };
  const me = ctx.user.memberId;
  return entries.map((a) => {
    const target = targetOf(a);
    const live = target !== null && states[target].get(a.entityId) === null;
    const deletedAt = target && states[target].get(a.entityId);
    const href = live
      ? `/${target}s/${a.entityId}`
      : deletedAt && !opts.deleted
        ? "/activity?deleted=1"
        : a.entity === "recurring"
          ? `/groups/${a.groupId}?tab=recurring`
          : a.entity === "member"
            ? `/groups/${a.groupId}?tab=members`
            : null;
    const until =
      a.action === "delete" && a.entity === target && a.latest && deletedAt
        ? restoreDeadline(deletedAt)
        : null;
    const restoreUntil = until === null ? null : new Date(until).toISOString();
    const restorable =
      until !== null &&
      Date.now() <= until &&
      mayChange(ctx, target!, a.entityId);
    const undoable =
      editUndoable(a) && live && mayChange(ctx, "expense", a.entityId);
    const actorIsYou = a.userId === ctx.user.id;
    const actor = actorIsYou ? "You" : a.userName;
    const d = a.data;
    let sentence = `${actor} ${a.summary}`;
    if (a.entity === "payment" && d?.fromMember && d.toMember && d.cents) {
      const who = (m: number, start: boolean) =>
        m === me ? (start ? "You" : "you") : (names.get(m) ?? "Someone");
      const amount = formatCents(d.cents);
      const paid = `${who(d.fromMember, true)} paid ${who(d.toMember, false)} ${amount}`;
      if (a.action === "delete" || a.action === "restore")
        sentence = `${actor} ${a.action}d a payment (${who(d.fromMember, false)} paid ${who(d.toMember, false)} ${amount})`;
      else if (a.actorMemberId === d.fromMember) sentence = paid;
      else if (a.actorMemberId === d.toMember)
        sentence = `${who(d.toMember, true)} got ${amount} from ${who(d.fromMember, false)}`;
      else
        sentence = `${actor} recorded ${who(d.fromMember, false)} paying ${who(d.toMember, false)} ${amount}`;
    }
    return {
      ...a,
      actorIsYou,
      sentence,
      href,
      restoreUntil,
      restorable,
      undoable,
    };
  });
}

/** An expense edit that kept what it replaced, with nothing about the expense since. */
const editUndoable = (a: AuditEntry) =>
  a.action === "update" && a.entity === "expense" && a.hasPrevious && a.latest;

/**
 * Undo an expense edit from the activity: write back the fields it
 * replaced and record an `undo` entry, in one transaction. Only the latest
 * change to the expense can be undone (409 once anything happened to it
 * since, an undo included), and only by whoever may edit it now (403).
 */
export function undoAudit(ctx: Ctx, auditId: number): ExpenseView {
  const a = getAudit(ctx.db, parse(id, auditId));
  if (!a) throw notFound("Activity entry");
  requireGroup(ctx, a.groupId);
  if (a.action !== "update" || a.entity !== "expense" || !a.hasPrevious)
    throw conflict("Only an edit to an expense can be undone");
  transaction(ctx.db, () => {
    const now = getExpense(ctx.db, a.entityId);
    if (!now) throw conflict("That expense was deleted since");
    if (!mayEditExpense(ctx, now))
      throw forbidden(
        "Only the person who added this expense or someone who paid it can undo its edits",
      );
    if (!a.latest)
      throw conflict(
        "That expense changed again since; only its latest edit can be undone",
      );
    const before = a.previous as ExpenseWrite;
    updateExpense(ctx.db, now.id, before);
    insertAudit(ctx.db, {
      groupId: now.groupId,
      userId: ctx.user.id,
      action: "undo",
      entity: "expense",
      entityId: now.id,
      summary: `undid an edit to "${before.title}" (${formatCents(before.totalCents)})`,
    });
  });
  return expenseView(ctx, a.entityId);
}

const idsOf = (entries: AuditEntry[], target: "expense" | "payment") => [
  ...new Set(
    entries.filter((a) => targetOf(a) === target).map((a) => a.entityId),
  ),
];
