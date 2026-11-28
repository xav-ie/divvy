import { z } from "zod";
import { insertAudit } from "../db/audit.ts";
import type { Db } from "../db/connection.ts";
import { getGroup, groupMembers, groupsForMember } from "../db/groups.ts";
import { getMembers, memberForUser } from "../db/members.ts";
import * as repo from "../db/recurring.ts";
import { transaction } from "../db/transaction.ts";
import { getUser } from "../db/users.ts";
import { formatCents } from "../domain/money.ts";
import {
  addDueHref,
  dueDate,
  dueMonths,
  monthName,
  monthOf,
  nextDueDate,
  todayLocal,
  type Month,
} from "../domain/recurring.ts";
import type { LocalDate } from "../domain/types.ts";
import { requireGroup, type Ctx } from "./context.ts";
import { forbidden, invalid, notFound } from "./errors.ts";
import { createExpense, previewExpense, type ExpenseView } from "./expenses.ts";
import { notifyDue } from "./notifications.ts";
import { parse } from "./parse.ts";
import { id, type ExpenseInput } from "./schemas.ts";

export const RecurringInput = z.object({
  title: z.string().trim().max(200).min(1, "Give the bill a title"),
  dayOfMonth: z
    .number()
    .int()
    .min(1, "Pick a day from 1 to 28")
    .max(28, "Pick a day from 1 to 28"),
  /** The usual amount: the form starts from it, and it follows what was last added. */
  amountCents: z
    .number({ error: "Enter the usual amount" })
    .int("Amounts must be whole cents")
    .positive("The amount must be more than $0.00"),
  /** member id -> weight. */
  split: z
    .record(
      z.string().regex(/^\d+$/, "Keys must be member ids"),
      z.number().min(0),
    )
    .refine(
      (s) => Object.values(s).some((w) => w > 0),
      "Split it between at least one person",
    ),
  payerMemberId: id,
  paused: z.boolean().default(false),
});
const MonthInput = z.object({
  month: z
    .string({ error: "Say which month, like 2026-01" })
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Months must look like 2026-01"),
});
const AddDueInput = MonthInput.extend({
  /** Instead of the usual amount (bills that vary, like electric). */
  amountCents: z
    .number()
    .int("Amounts must be whole cents")
    .positive("The amount must be more than $0.00")
    .optional(),
});

export type RecurringInput = z.input<typeof RecurringInput>;
export type RecurringPatch = Partial<RecurringInput>;
export type AddDueInput = z.input<typeof AddDueInput>;

export interface RecurringView extends repo.Recurring {
  status: "due" | "upcoming";
  /** Months due now, oldest first; none while paused. */
  due: Month[];
  /** The next date after today it comes due. */
  nextDue: LocalDate;
  /** The acting user created the template or the group, so may edit or delete it. */
  canEdit: boolean;
}

/** One month of a repeating bill waiting for someone to add or skip it. */
export interface DueBill {
  recurringId: number;
  groupId: number;
  title: string;
  /** The usual amount. */
  amountCents: number;
  month: Month;
  /** Its day in that month. */
  date: LocalDate;
}

const none: ReadonlySet<Month> = new Set();

function view(
  ctx: Ctx,
  t: repo.Recurring,
  handled: ReadonlySet<Month>,
  today: LocalDate,
): RecurringView {
  const due = dueMonths(t, handled, today);
  return {
    ...t,
    status: due.length ? "due" : "upcoming",
    due,
    nextDue: nextDueDate(t, handled, today),
    canEdit:
      t.createdBy === ctx.user.id ||
      getGroup(ctx.db, t.groupId)?.createdBy === ctx.user.id,
  };
}

function build(ctx: Ctx, groupId: number, raw: unknown): repo.RecurringWrite {
  const r = parse(RecurringInput, raw);
  const members = new Set(groupMembers(ctx.db, groupId).map((m) => m.id));
  const split = Object.fromEntries(
    Object.entries(r.split)
      .filter(([, w]) => w > 0)
      .map(([m, w]) => [Number(m), w]),
  );
  if (
    !members.has(r.payerMemberId) ||
    Object.keys(split).some((m) => !members.has(Number(m)))
  )
    throw invalid("Everyone on a repeating bill must be in the group");
  return { ...r, split, groupId };
}

function audit(
  ctx: Ctx,
  t: { groupId: number; title: string },
  action: "create" | "update" | "delete",
  entityId: number,
  summary: string,
): void {
  insertAudit(ctx.db, {
    groupId: t.groupId,
    userId: ctx.user.id,
    action,
    entity: "recurring",
    entityId,
    summary,
  });
}

function requireRecurring(ctx: Ctx, recurringId: number): repo.Recurring {
  const t = repo.getRecurring(ctx.db, parse(id, recurringId));
  if (!t) throw notFound("Repeating bill");
  requireGroup(ctx, t.groupId);
  return t;
}

function requireEditable(
  ctx: Ctx,
  recurringId: number,
  action: string,
): repo.Recurring {
  const t = requireRecurring(ctx, recurringId);
  if (!view(ctx, t, none, todayLocal()).canEdit)
    throw forbidden(
      `Only the person who added this repeating bill or the group's creator can ${action} it`,
    );
  return t;
}

/** The month, checked to be due for `t`; a 400 saying why not otherwise. */
function requireDue(
  db: Db,
  t: repo.Recurring,
  raw: unknown,
  today: LocalDate,
): Month {
  const { month } = parse(MonthInput, raw);
  const handled = repo.handledMonths(db).get(t.id) ?? none;
  if (dueMonths(t, handled, today).includes(month)) return month;
  if (handled.has(month))
    throw invalid(
      `"${t.title}" is already added or skipped for ${monthName(month)}`,
    );
  if (t.paused) throw invalid(`"${t.title}" is paused`);
  throw invalid(`"${t.title}" isn't due for ${monthName(month)}`);
}

export function listRecurring(
  ctx: Ctx,
  groupId: number,
  today = todayLocal(),
): RecurringView[] {
  const group = requireGroup(ctx, parse(id, groupId));
  const handled = repo.handledMonths(ctx.db);
  return repo
    .listRecurring(ctx.db, group.id)
    .map((t) => view(ctx, t, handled.get(t.id) ?? none, today));
}

/**
 * Every due month of the repeating bills in one group, or in all of the
 * acting user's groups when `groupId` is omitted; oldest first.
 */
export function listDue(
  ctx: Ctx,
  groupId?: number,
  today = todayLocal(),
): DueBill[] {
  const groups =
    groupId === undefined
      ? groupsForMember(ctx.db, ctx.user.memberId).map((g) => g.id)
      : [requireGroup(ctx, parse(id, groupId)).id];
  const handled = repo.handledMonths(ctx.db);
  return groups
    .flatMap((g) => repo.listRecurring(ctx.db, g))
    .flatMap((t) =>
      dueMonths(t, handled.get(t.id) ?? none, today).map((month): DueBill => ({
        recurringId: t.id,
        groupId: t.groupId,
        title: t.title,
        amountCents: t.amountCents,
        month,
        date: dueDate(month, t.dayOfMonth),
      })),
    )
    .sort(
      (a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title),
    );
}

/** Add a repeating bill to a group. Any member may. Its first month is this one. */
export function createRecurring(
  ctx: Ctx,
  groupId: number,
  input: RecurringInput,
  today = todayLocal(),
): RecurringView {
  const group = requireGroup(ctx, parse(id, groupId));
  const r = build(ctx, group.id, input);
  const recurringId = transaction(ctx.db, () => {
    const recurringId = repo.insertRecurring(
      ctx.db,
      r,
      ctx.user.id,
      monthOf(today),
    );
    audit(
      ctx,
      r,
      "create",
      recurringId,
      `added the repeating bill "${r.title}"`,
    );
    return recurringId;
  });
  return view(ctx, repo.getRecurring(ctx.db, recurringId)!, none, today);
}

/**
 * Change some fields (including `paused`). Template or group creator only.
 * Resuming starts it again from this month, so months while paused never
 * come due.
 */
export function updateRecurring(
  ctx: Ctx,
  recurringId: number,
  patch: RecurringPatch,
  today = todayLocal(),
): RecurringView {
  const t = requireEditable(ctx, recurringId, "edit");
  const r = build(ctx, t.groupId, { ...t, ...patch });
  transaction(ctx.db, () => {
    repo.updateRecurring(ctx.db, t.id, r);
    if (t.paused && !r.paused) repo.startFrom(ctx.db, t.id, monthOf(today));
    const what =
      r.paused === t.paused ? "edited" : r.paused ? "paused" : "resumed";
    audit(ctx, r, "update", t.id, `${what} the repeating bill "${r.title}"`);
  });
  return listRecurring(ctx, t.groupId, today).find((x) => x.id === t.id)!;
}

/** Delete a template; expenses already added from it stay. Template or group creator only. */
export function deleteRecurring(ctx: Ctx, recurringId: number): void {
  const t = requireEditable(ctx, recurringId, "delete");
  transaction(ctx.db, () => {
    repo.deleteRecurring(ctx.db, t.id);
    audit(ctx, t, "delete", t.id, `deleted the repeating bill "${t.title}"`);
  });
}

/**
 * The expense a template starts `month` from: one item for `cents` split by
 * its weights (equally when they're all the same), its payer paying all,
 * dated its day, leftover cents to the template's creator.
 */
function templateExpense(
  db: Db,
  t: repo.Recurring,
  month: Month,
  cents: number,
) {
  const weights = Object.values(t.split);
  return {
    title: t.title,
    date: dueDate(month, t.dayOfMonth),
    items: [
      {
        name: t.title,
        quantity: 1,
        unitCents: cents,
        splitType: weights.every((w) => w === weights[0])
          ? ("equal" as const)
          : ("shares" as const),
        split: t.split,
      },
    ],
    taxCents: 0,
    tipCents: 0,
    discountCents: 0,
    taxMode: "amount" as const,
    taxValue: 0,
    tipMode: "amount" as const,
    tipValue: 0,
    discountMode: "amount" as const,
    discountValue: 0,
    payers: { [t.payerMemberId]: cents },
    notes: "",
    category: null,
    oddCentsTo: memberForUser(db, t.createdBy)?.id,
  };
}

/** What "Add it" opens the expense form with: the template's expense for a due month. */
export function duePrefill(
  ctx: Ctx,
  recurringId: number,
  month: unknown,
  today = todayLocal(),
) {
  const t = requireRecurring(ctx, recurringId);
  const due = requireDue(ctx.db, t, { month }, today);
  const expense = templateExpense(ctx.db, t, due, t.amountCents);
  return {
    recurringId: t.id,
    groupId: t.groupId,
    month: due,
    expense: { ...expense, creatorMemberId: expense.oddCentsTo },
  };
}

/**
 * Add a due month as an expense linked to the template. Any member may.
 * `expense` is what the form saved (default: the template's, for
 * `amountCents` or the usual amount). The month counts as handled from then
 * on, and the usual amount becomes the expense's total. `groupId`, when
 * given, must be the template's group.
 */
export function addDue(
  ctx: Ctx,
  recurringId: number,
  input: AddDueInput,
  expense?: ExpenseInput,
  today = todayLocal(),
  groupId?: number,
): ExpenseView {
  const t = requireRecurring(ctx, recurringId);
  const a = parse(AddDueInput, input);
  if (groupId !== undefined && groupId !== t.groupId)
    throw invalid("That repeating bill belongs to another group");
  return transaction(ctx.db, () => {
    const month = requireDue(ctx.db, t, a, today);
    const base =
      expense ??
      templateExpense(ctx.db, t, month, a.amountCents ?? t.amountCents);
    const full: ExpenseInput = {
      ...base,
      recurringId: t.id,
      recurringMonth: month,
      oddCentsTo: memberForUser(ctx.db, t.createdBy)?.id,
    };
    const total = previewExpense(ctx, t.groupId, full).totalCents;
    const e = createExpense(
      ctx,
      t.groupId,
      full,
      `added "${t.title}" for ${monthName(month)} (${formatCents(total)})`,
    );
    repo.setAmount(ctx.db, t.id, e.totalCents);
    return e;
  });
}

/** Record a due month as skipped, so nobody pays it through divvy. Any member may. */
export function skipDue(
  ctx: Ctx,
  recurringId: number,
  input: { month: string },
  today = todayLocal(),
): { month: Month } {
  const t = requireRecurring(ctx, recurringId);
  return transaction(ctx.db, () => {
    const month = requireDue(ctx.db, t, input, today);
    repo.insertSkip(ctx.db, t.id, month, ctx.user.id);
    audit(
      ctx,
      t,
      "update",
      t.id,
      `skipped "${t.title}" for ${monthName(month)}`,
    );
    return { month };
  });
}

export interface Reminder {
  recurringId: number;
  title: string;
  month: Month;
  /** The payer's user; null for a placeholder, who gets no push. */
  userId: number | null;
}

/**
 * Push each repeating bill's payer once per due month they haven't heard
 * about ("Rent is due: add it"), when their New expenses switch is on. Never
 * creates an expense. Safe to run any number of times a day.
 */
export function remindDue(db: Db, today = todayLocal()): Reminder[] {
  const handled = repo.handledMonths(db);
  const out: Reminder[] = [];
  for (const t of repo.listRecurring(db)) {
    const months = dueMonths(t, handled.get(t.id) ?? none, today).filter(
      (m) => t.remindedMonth === null || m > t.remindedMonth,
    );
    if (months.length === 0) continue;
    const userId = getMembers(db, [t.payerMemberId])[0]?.userId ?? null;
    const user = userId === null ? undefined : getUser(db, userId);
    const g = getGroup(db, t.groupId);
    const group = g ? `${g.emoji} ${g.name}`.trim() : "";
    for (const month of months) {
      if (user)
        notifyDue(db, user, {
          title: `${t.title} is due: add it`,
          body: `${monthName(month)} · ${formatCents(t.amountCents)}. ${group}`.trim(),
          url: addDueHref({ groupId: t.groupId, recurringId: t.id, month }),
        });
      out.push({ recurringId: t.id, title: t.title, month, userId });
    }
    repo.setReminded(db, t.id, months.at(-1)!);
  }
  return out;
}
