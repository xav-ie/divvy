import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { api, UNEXPECTED } from "../../src/client/api.ts";
import { ExpenseMatch, Me, Token } from "../../src/client/responses.ts";

/** The next fetch answers `body` as JSON with `status`. */
function answer(body: unknown, status = 200) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      status === 204
        ? new Response(null, { status })
        : Response.json(body, { status }),
    ),
  );
}

afterEach(() => vi.unstubAllGlobals());

const me = {
  id: 1,
  name: "Ana",
  memberId: 3,
  venmo: null,
  venmoStatus: null,
  hasVenmoAvatar: false,
};

describe("typed API responses", () => {
  it("parses the response with the schema, dropping what it doesn't list", async () => {
    answer({ ...me, email: "ana@example.com", created: "2026-01-01" });
    const u = await api("GET", "/api/me", undefined, Me);
    expect(u).toEqual(me);
  });

  it("parses lists", async () => {
    const token = {
      id: 2,
      name: "Claude",
      prefix: "divvy_1a2b3c4d",
      created: "2026-11-01 10:00:00",
      lastUsed: null,
      revoked: null,
    };
    answer([token]);
    expect(await api("GET", "/api/tokens", undefined, z.array(Token))).toEqual([
      token,
    ]);
  });

  it("throws UNEXPECTED when the shape changed under the page", async () => {
    answer({ ...me, venmoStatus: "gone" });
    await expect(api("GET", "/api/me", undefined, Me)).rejects.toThrow(
      UNEXPECTED,
    );
    answer([{ id: 4, title: "Rent", date: "11/01/2026", groupName: "Flat" }]);
    await expect(
      api("GET", "/api/expenses/search?q=r", undefined, z.array(ExpenseMatch)),
    ).rejects.toThrow(UNEXPECTED);
  });

  it("still throws the server's own error first", async () => {
    answer({ error: "Name can't be empty" }, 400);
    await expect(api("PATCH", "/api/me", { name: "" }, Me)).rejects.toThrow(
      "Name can't be empty",
    );
  });

  it("returns the body as is without a schema", async () => {
    answer({ anything: true });
    expect(await api("POST", "/api/who", {})).toEqual({ anything: true });
    answer(null, 204);
    expect(await api("DELETE", "/api/tokens/2")).toBeUndefined();
  });
});
