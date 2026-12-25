import { json } from "../api/http.ts";
import type { Db } from "../db/connection.ts";
import type { User } from "../db/users.ts";
import { userForToken } from "../services/tokens.ts";

/** Failed token attempts allowed per client per window before 429s. */
const MAX_FAILURES = 10;
const WINDOW_MS = 60_000;
// ponytail: in-memory and per process; fine for one household server.
const failures = new Map<string, { count: number; until: number }>();

/** Failures for this client in the current window (expired windows reset). */
function failuresFor(client: string, now: number) {
  const f = failures.get(client);
  if (!f || f.until <= now) return { count: 0, until: now + WINDOW_MS };
  return f;
}

const unauthorized = (error: string, invalid: boolean) =>
  json({ error }, 401, {
    "www-authenticate": `Bearer realm="divvy"${invalid ? ', error="invalid_token"' : ""}`,
  });

/**
 * The owner of `Authorization: Bearer <personal access token>`, or the 401/429
 * to send back. Bad tokens count against `client`, ten a minute.
 */
export function bearerUser(
  request: Request,
  db: Db,
  client: string,
  now = Date.now(),
): User | Response {
  const tried = failuresFor(client, now);
  if (tried.count >= MAX_FAILURES)
    return json({ error: "Too many bad tokens; wait a minute" }, 429, {
      "retry-after": String(Math.ceil((tried.until - now) / 1000)),
    });
  const header = request.headers.get("authorization") ?? "";
  const token = /^Bearer\s+(\S+)$/i.exec(header)?.[1];
  if (!token) return unauthorized("Send Authorization: Bearer <token>", false);
  const user = userForToken(db, token);
  if (!user) {
    failures.set(client, { ...tried, count: tried.count + 1 });
    return unauthorized("That token is invalid or revoked", true);
  }
  return user;
}
