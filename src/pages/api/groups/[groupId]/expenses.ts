import { publicExpense, route } from "../../../../api/http.ts";
import {
  createExpense,
  listExpenses,
  previewExpense,
} from "../../../../services/expenses.ts";
import { receiptPathFor } from "../../../../services/receipts.ts";
import { linkAttachments } from "../../../../services/attachments.ts";
import { addDue } from "../../../../services/recurring.ts";
import { transaction } from "../../../../db/transaction.ts";
import type { ExpenseInput } from "../../../../services/schemas.ts";

export const GET = route(({ ctx, params }) =>
  listExpenses(ctx, Number(params.groupId)),
);

/**
 * `?dryRun=1` validates and returns the computed shares without saving.
 * Optional `receiptId` links a scanned receipt; `attachmentIds` links files
 * uploaded to POST /api/attachments for this expense. `recurring: { id,
 * month }` saves it as that repeating bill's due month ("Add it").
 */
export const POST = route(({ ctx, params, body, url }) => {
  const groupId = Number(params.groupId);
  const { recurring, ...fields } = (body ?? {}) as {
    recurring?: { id?: unknown; month?: unknown };
  };
  const input = publicExpense(fields) as ExpenseInput;
  if (url.searchParams.get("dryRun"))
    return previewExpense(ctx, groupId, input);
  const extra = body as { receiptId?: unknown; attachmentIds?: unknown } | null;
  return transaction(ctx.db, () => {
    const full = {
      ...input,
      ...receiptPathFor(ctx, groupId, extra?.receiptId),
    };
    const e = recurring
      ? addDue(
          ctx,
          Number(recurring.id),
          { month: recurring.month as string },
          full,
          undefined,
          groupId,
        )
      : createExpense(ctx, groupId, full);
    linkAttachments(ctx, e.id, extra?.attachmentIds);
    return e;
  });
});
