import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { json } from "../api/http.ts";
import { bearerUser } from "../auth/bearer.ts";
import { getDb } from "../db/connection.ts";
import { createServer } from "./server.ts";

/** A browser page on another site; assistants don't send Origin, the app's own pages send their own. */
function foreignOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const host = request.headers.get("host") ?? new URL(request.url).host;
  try {
    return new URL(origin).host !== host;
  } catch {
    return true;
  }
}

/**
 * The HTTP MCP endpoint: stateless Streamable HTTP, authenticated only by
 * `Authorization: Bearer <personal access token>`, acting as its owner.
 */
export async function handleMcp(
  request: Request,
  client: string,
  now = Date.now(),
): Promise<Response> {
  if (foreignOrigin(request))
    return json({ error: "Cross-origin requests aren't allowed" }, 403);
  const db = getDb();
  const user = bearerUser(request, db, client, now);
  if (user instanceof Response) return user;
  // Stateless: no sessions to resume (GET) or end (DELETE).
  if (request.method !== "POST")
    return json(
      { error: "This MCP server is stateless; send requests with POST" },
      405,
      { allow: "POST" },
    );
  const server = createServer({ db, user });
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  await server.connect(transport);
  try {
    return await transport.handleRequest(request);
  } finally {
    await server.close();
  }
}
