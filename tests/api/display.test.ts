import { beforeAll, describe, expect, it } from "vitest";
import { apiClient } from "./client.ts";

let call: Awaited<ReturnType<typeof apiClient>>;
const people: Record<
  string,
  { cookie: string; token: string; groupId: number }
> = {};

beforeAll(async () => {
  call = await apiClient([], {
    DIVVY_AUTH_MODE: "picker",
    DIVVY_SESSION_SECRET: "s".repeat(32),
  });
  for (const name of ["Ana", "Ben"]) {
    const res = await call("POST", "/api/who", {
      body: { name, email: `${name.toLowerCase()}@example.com` },
    });
    const cookie = res.headers.get("set-cookie")!.split(";")[0]!;
    const group = await call("POST", "/api/groups", {
      headers: { cookie },
      body: { name: `${name}'s place` },
    });
    await call("PATCH", `/api/groups/${group.body.id}`, {
      headers: { cookie },
      body: { chores: true },
    });
    const t = await call("POST", "/api/tokens", {
      headers: { cookie },
      body: { name: "Fridge" },
    });
    people[name] = { cookie, token: t.body.token, groupId: group.body.id };
  }
});

const bearer = (token: string) => ({
  headers: { authorization: `Bearer ${token}` },
});

describe("GET /display/:groupId", () => {
  it("serves the token owner's group", async () => {
    const { token, groupId } = people.Ana!;
    const res = await call("GET", `/display/${groupId}`, bearer(token));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ group: "Ana's place", chores: [] });
  });

  it("needs a token, not a cookie, and only reaches the owner's groups", async () => {
    const ana = people.Ana!;
    expect((await call("GET", `/display/${ana.groupId}`)).status).toBe(401);
    expect(
      (
        await call("GET", `/display/${ana.groupId}`, {
          headers: { cookie: ana.cookie },
        })
      ).status,
    ).toBe(401);
    expect(
      (await call("GET", `/display/${ana.groupId}`, bearer(people.Ben!.token)))
        .status,
    ).toBe(404);
  });
});
