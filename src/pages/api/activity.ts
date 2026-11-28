import { route } from "../../api/http.ts";
import { listActivity } from "../../services/activity.ts";

/** `?before=<entry id>` pages back; `?deleted=1` lists only what can still come back. */
export const GET = route(({ ctx, url }) =>
  listActivity(ctx, {
    limit: Number(url.searchParams.get("limit")) || undefined,
    before: Number(url.searchParams.get("before")) || undefined,
    deleted: url.searchParams.get("deleted") === "1",
  }),
);
