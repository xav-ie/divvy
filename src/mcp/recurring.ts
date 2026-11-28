import { z } from "zod";
import { formatCents } from "../domain/money.ts";
import { monthName } from "../domain/recurring.ts";
import {
  addDue,
  createRecurring,
  listDue,
  listRecurring,
  skipDue,
  type RecurringView,
} from "../services/recurring.ts";
import type { Ctx } from "../services/context.ts";
import {
  centsArg,
  groupArg,
  groupPeople,
  handle,
  personArg,
  resolveGroup,
  type Register,
} from "./tools.ts";

function recurringOut(ctx: Ctx, t: RecurringView) {
  const p = groupPeople(ctx, t.groupId);
  return {
    id: t.id,
    title: t.title,
    dayOfMonth: t.dayOfMonth,
    usualAmount: formatCents(t.amountCents),
    usualAmountCents: t.amountCents,
    paidBy: p.names.get(t.payerMemberId) ?? "Someone",
    weights: Object.fromEntries(
      Object.entries(t.split).map(([id, w]) => [
        p.names.get(Number(id)) ?? id,
        w,
      ]),
    ),
    status: t.status,
    dueMonths: t.due,
    nextDue: t.nextDue,
    paused: t.paused,
  };
}

const monthArg = z
  .string()
  .describe("The due month, YYYY-MM, as listed by list_due_bills");

const HOW = `A repeating bill never adds an expense by itself: from its day each month it is due until someone adds it as an expense or skips that month.`;

export const registerRecurring: Register = (server, ctx) => {
  server.registerTool(
    "list_recurring",
    {
      description: `A group's repeating bills (monthly templates: title, usual amount, split, payer, day). ${HOW} status: "due" (dueMonths lists the months waiting) or "upcoming" (nextDue is the next date).`,
      inputSchema: { group: groupArg },
      annotations: { readOnlyHint: true },
    },
    ({ group }) =>
      handle(() => ({
        recurring: listRecurring(ctx, resolveGroup(ctx, group)).map((t) =>
          recurringOut(ctx, t),
        ),
      })),
  );

  server.registerTool(
    "add_recurring",
    {
      description: `Add a monthly repeating bill (rent, internet, electric) with its usual amount. ${HOW} Bills that vary fit too: the amount can change each time it is added. Confirm the details with the user before calling.`,
      inputSchema: {
        group: groupArg,
        title: z.string(),
        day_of_month: z.number().int().min(1).max(28),
        amount_cents: centsArg.positive().describe("The usual monthly amount"),
        paid_by: personArg
          .optional()
          .describe("Who pays the bill; default you"),
        split_among: z
          .array(personArg)
          .optional()
          .describe("Equal split; default everyone"),
        weights: z
          .record(personArg, z.number().nonnegative())
          .optional()
          .describe(
            "Unequal split: person -> weight (e.g. 2 and 1 for two thirds and one third)",
          ),
      },
    },
    (a) =>
      handle(() => {
        const groupId = resolveGroup(ctx, a.group);
        const p = groupPeople(ctx, groupId);
        const split = a.weights
          ? p.byId(a.weights)
          : Object.fromEntries(
              (a.split_among?.map((r) => p.person(r)) ?? p.members).map((m) => [
                String(m.id),
                1,
              ]),
            );
        const t = createRecurring(ctx, groupId, {
          title: a.title,
          dayOfMonth: a.day_of_month,
          amountCents: a.amount_cents,
          split,
          payerMemberId: p.person(a.paid_by ?? "me").id,
        });
        return { recurring: recurringOut(ctx, t) };
      }),
  );

  server.registerTool(
    "list_due_bills",
    {
      description: `Repeating bills waiting for someone to add or skip them, oldest first: in one group, or in all of the user's groups. ${HOW}`,
      inputSchema: {
        group: groupArg.optional().describe("Default: all your groups"),
      },
      annotations: { readOnlyHint: true },
    },
    ({ group }) =>
      handle(() => ({
        due: listDue(
          ctx,
          group === undefined ? undefined : resolveGroup(ctx, group),
        ).map((d) => ({
          recurringId: d.recurringId,
          groupId: d.groupId,
          title: d.title,
          month: d.month,
          monthName: monthName(d.month),
          date: d.date,
          usualAmount: formatCents(d.amountCents),
          usualAmountCents: d.amountCents,
        })),
      })),
  );

  server.registerTool(
    "add_due_bill",
    {
      description:
        "Add a due repeating bill as an expense for its month: its title, split and payer, dated its day, for the usual amount or amount_cents. Call it only when the user asks to add that bill; their request is the confirmation. The usual amount becomes what was added, so the next month starts from it.",
      inputSchema: {
        recurring_id: z.number().int(),
        month: monthArg,
        amount_cents: centsArg
          .positive()
          .optional()
          .describe("This month's amount, when it differs from the usual one"),
      },
    },
    (a) =>
      handle(() => {
        const e = addDue(ctx, a.recurring_id, {
          month: a.month,
          amountCents: a.amount_cents,
        });
        return {
          expenseId: e.id,
          title: e.title,
          date: e.date,
          total: formatCents(e.totalCents),
        };
      }),
  );

  server.registerTool(
    "skip_due_bill",
    {
      description:
        "Skip a due repeating bill for one month: nothing is added and it stops being due. Logged in the group's activity. Confirm with the user first.",
      inputSchema: { recurring_id: z.number().int(), month: monthArg },
    },
    (a) => handle(() => skipDue(ctx, a.recurring_id, { month: a.month })),
  );
};
