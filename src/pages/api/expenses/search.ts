import { route } from "../../../api/http.ts";
import { searchExpenses } from "../../../services/expenses.ts";

/** `?q=dinner` -> expenses in your groups whose title contains it, newest first. */
export const GET = route(({ ctx, url }) =>
  searchExpenses(
    ctx,
    url.searchParams.get("q") ?? "",
    Number(url.searchParams.get("limit")) || undefined,
  ),
);
