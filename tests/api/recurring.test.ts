import { beforeAll, describe, expect, it } from "vitest";
import { todayLocal } from "../../src/domain/recurring.ts";
import { apiClient } from "./client.ts";

let call: Awaited<ReturnType<typeof apiClient>>;
beforeAll(async () => {
  call = await apiClient(["ana@example.com", "ben@example.com"]);
});

describe("repeating bills api", () => {
  it("creates, lists, adds from the form, skips, edits and deletes templates", async () => {
    const group = (
      await call("POST", "/api/groups", { body: { name: "Flat" } })
    ).body;
    const ben = (
      await call("POST", `/api/groups/${group.id}/members`, {
        body: { email: "ben@example.com" },
      })
    ).body;
    const me = (await call("GET", "/api/me")).body;
    const a = me.memberId;
    const month = todayLocal().slice(0, 7);
    const missing = await call("POST", `/api/groups/${group.id}/recurring`, {
      body: {
        title: "Power",
        dayOfMonth: 1,
        split: { [a]: 1 },
        payerMemberId: a,
      },
    });
    expect(missing.body).toEqual({
      error: "amountCents: Enter the usual amount",
    });

    // Nothing is added by creating it; this month is due from the 1st.
    const created = await call("POST", `/api/groups/${group.id}/recurring`, {
      body: {
        title: "Internet",
        dayOfMonth: 1,
        amountCents: 4200,
        split: { [a]: 1, [ben.id]: 1 },
        payerMemberId: a,
      },
    });
    expect(created.status).toBe(200);
    expect(created.body).toMatchObject({
      title: "Internet",
      amountCents: 4200,
      status: "due",
      due: [month],
      paused: false,
    });
    expect(
      (await call("GET", `/api/groups/${group.id}/expenses`)).body,
    ).toEqual([]);

    // "Add it": the form posts the expense with the bill and month.
    const form = {
      title: "Internet",
      date: `${month}-01`,
      items: [
        {
          name: "Internet",
          quantity: 1,
          unitCents: 4500,
          splitType: "equal",
          split: { [a]: 1, [ben.id]: 1 },
        },
      ],
      payers: { [a]: 4500 },
      recurring: { id: created.body.id, month },
    };
    const added = await call("POST", `/api/groups/${group.id}/expenses`, {
      as: "ben@example.com",
      body: form,
    });
    expect(added.status).toBe(200);
    expect(added.body).toMatchObject({
      recurringId: created.body.id,
      recurringMonth: month,
      totalCents: 4500,
    });
    const list = await call("GET", `/api/groups/${group.id}/recurring`);
    expect(list.body).toMatchObject([
      { id: created.body.id, amountCents: 4500, due: [], status: "upcoming" },
    ]);
    // The month is handled: neither a second add nor a skip goes through.
    const twice = await call("POST", `/api/groups/${group.id}/expenses`, {
      body: form,
    });
    expect(twice.status).toBe(400);
    expect(
      (
        await call("POST", `/api/recurring/${created.body.id}/skip`, {
          body: { month },
        })
      ).status,
    ).toBe(400);

    // Deleting the expense brings the month back; skipping handles it.
    expect(
      (await call("DELETE", `/api/expenses/${added.body.id}`)).status,
    ).toBe(204);
    const skipped = await call(
      "POST",
      `/api/recurring/${created.body.id}/skip`,
      { as: "ben@example.com", body: { month } },
    );
    expect(skipped.body).toEqual({ month });

    // Without the bill fields a client can't link an expense by hand.
    const plain = await call("POST", `/api/groups/${group.id}/expenses`, {
      body: { ...form, recurring: undefined, recurringId: created.body.id },
    });
    expect(plain.body.recurringId).toBeNull();

    const patched = await call("PATCH", `/api/recurring/${created.body.id}`, {
      body: { paused: true },
    });
    expect(patched.body).toMatchObject({ paused: true, due: [] });
    expect(
      (
        await call("DELETE", `/api/recurring/${created.body.id}`, {
          as: "ben@example.com",
        })
      ).status,
    ).toBe(403);
    expect(
      (await call("DELETE", `/api/recurring/${created.body.id}`)).status,
    ).toBe(204);
  });
});
