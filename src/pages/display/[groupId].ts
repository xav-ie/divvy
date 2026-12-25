import type { APIRoute } from "astro";
import { clientAddress, json } from "../../api/http.ts";
import { bearerUser } from "../../auth/bearer.ts";
import { getDb } from "../../db/connection.ts";
import { displayChores } from "../../services/display.ts";
import { ServiceError } from "../../services/errors.ts";

/** Read-only chores for a wall display; authenticates by bearer token, not by the app's sign-in. */
export const GET: APIRoute = (context) => {
  const db = getDb();
  const user = bearerUser(context.request, db, clientAddress(context));
  if (user instanceof Response) return user;
  try {
    return json(displayChores({ db, user }, Number(context.params.groupId)));
  } catch (err) {
    if (err instanceof ServiceError)
      return json({ ...err.data, error: err.message }, err.status);
    throw err;
  }
};
