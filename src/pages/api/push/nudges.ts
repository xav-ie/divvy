import { route } from "../../../api/http.ts";
import { reportNudge } from "../../../services/notifications.ts";
import type { NudgeInput } from "../../../services/schemas.ts";

/** `{ event: "dismissed", offer }` or `{ event: "blocked" }`, so others can tell "never asked" from "not now". */
export const POST = route(({ ctx, body }) => {
  reportNudge(ctx, body as NudgeInput);
});
