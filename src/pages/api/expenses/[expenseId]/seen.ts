import { route } from "../../../../api/http.ts";
import { reportSeen } from "../../../../services/seen.ts";
import type { SeenInput } from "../../../../services/schemas.ts";

/** `{ event }`: "viewed" from the expense page, "delivered" or "opened" from the service worker. */
export const POST = route(({ ctx, params, body }) =>
  reportSeen(ctx, Number(params.expenseId), body as SeenInput),
);
