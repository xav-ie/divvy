import { route } from "../../../../api/http.ts";
import { skipDue } from "../../../../services/recurring.ts";

/** `{ month }` -> `{ month }`: that due month is skipped. */
export const POST = route(({ ctx, params, body }) =>
  skipDue(ctx, Number(params.recurringId), body as { month: string }),
);
