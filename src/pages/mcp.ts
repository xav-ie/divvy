import type { APIRoute } from "astro";
import { clientAddress } from "../api/http.ts";
import { handleMcp } from "../mcp/http.ts";

/** MCP over Streamable HTTP; authenticates by bearer token, not by the app's sign-in. */
export const ALL: APIRoute = (context) =>
  handleMcp(context.request, clientAddress(context));
