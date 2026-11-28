import { route } from "../../../../api/http.ts";
import { undoAudit } from "../../../../services/activity.ts";

/** Undo an expense edit (only its latest change) -> the expense as it was. */
export const POST = route(({ ctx, params }) =>
  undoAudit(ctx, Number(params.auditId)),
);
