import { beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import {
  Config,
  CreatedGroup,
  EmailList,
  ExpenseMatch,
  Me,
  Named,
  NewToken,
  NotifyPrefs,
  RecurringBill,
  Token,
} from "../../src/client/responses.ts";
import { apiClient } from "./client.ts";

const ANA = "ana@example.com";
let call: Awaited<ReturnType<typeof apiClient>>;

beforeAll(async () => {
  call = await apiClient([ANA]);
});

/** The body of a successful call, as the islands' schema reads it. */
async function fits(
  schema: z.ZodType,
  method: string,
  path: string,
  body?: unknown,
) {
  const res = await call(method, path, { as: ANA, body });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
  const parsed = schema.safeParse(res.body);
  expect(parsed.error?.issues ?? []).toEqual([]);
  return parsed.data as Record<string, unknown> & { id?: number };
}

describe("what the server sends fits what the islands read", () => {
  it("covers the profile, groups, members, tokens and emails", async () => {
    await fits(Config, "GET", "/api/config");
    await fits(Me, "GET", "/api/me");
    await fits(Me, "PATCH", "/api/me", { name: "Ana" });
    await fits(NotifyPrefs, "PATCH", "/api/push", { expenses: false });
    const group = await fits(CreatedGroup, "POST", "/api/groups", {
      name: "Flat",
    });
    await fits(Named, "POST", `/api/groups/${group.id}/members`, {
      name: "Cy",
    });
    await fits(NewToken, "POST", "/api/tokens", { name: "Claude" });
    await fits(z.array(Token), "GET", "/api/tokens");
    await fits(EmailList, "GET", "/api/me/emails");
  });

  it("covers search and repeating bills", async () => {
    const group = await fits(CreatedGroup, "POST", "/api/groups", {
      name: "Cabin",
    });
    const me = await fits(Me, "GET", "/api/me");
    await call("POST", `/api/groups/${group.id}/expenses`, {
      as: ANA,
      body: {
        title: "Firewood",
        date: "2026-11-01",
        items: [
          {
            name: "Firewood",
            quantity: 1,
            unitCents: 2000,
            splitType: "equal",
            split: { [me.memberId as number]: 1 },
          },
        ],
        payers: { [me.memberId as number]: 2000 },
      },
    });
    const found = await fits(
      z.array(ExpenseMatch),
      "GET",
      "/api/expenses/search?q=fire",
    );
    expect(found).toHaveLength(1);
    await call("POST", `/api/groups/${group.id}/recurring`, {
      as: ANA,
      body: {
        title: "Rent",
        dayOfMonth: 1,
        amountCents: 100000,
        split: { [me.memberId as number]: 1 },
        payerMemberId: me.memberId,
      },
    });
    const bills = await fits(
      z.array(RecurringBill),
      "GET",
      `/api/groups/${group.id}/recurring`,
    );
    expect(bills).toHaveLength(1);
  });
});
