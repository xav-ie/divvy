import { describe, expect, it } from "vitest";
import { listActivity } from "../../src/services/activity.ts";
import { ServiceError } from "../../src/services/errors.ts";
import { createExpense, deleteExpense } from "../../src/services/expenses.ts";
import { createGroup } from "../../src/services/groups.ts";
import { addMember } from "../../src/services/members.ts";
import {
  deletePayment,
  getPayment,
  recordPayment,
} from "../../src/services/payments.ts";
import { setup, simpleExpense, type Setup } from "../helpers.ts";

const status = (fn: () => unknown) => {
  try {
    fn();
    return "ok";
  } catch (e) {
    if (e instanceof ServiceError) return e.status;
    throw e;
  }
};

function house({ as }: Setup) {
  const ana = as("ana@example.com");
  const ben = as("ben@example.com");
  const cy = as("cy@example.com");
  const eve = as("eve@example.com");
  const g = createGroup(ana, { name: "House" });
  addMember(ana, g.id, { email: "ben@example.com" });
  addMember(ana, g.id, { email: "cy@example.com" });
  const [a, b] = [ana.user.memberId, ben.user.memberId];
  return { ana, ben, cy, eve, g, a, b };
}

describe("activity links", () => {
  it("links entries to their live expense or payment, and nothing once deleted", () =>
    setup(async (fx) => {
      const { ana, ben, g, a, b } = house(fx);
      const e = createExpense(
        ana,
        g.id,
        simpleExpense("Pizza", 2000, a, [a, b]),
      );
      const p = recordPayment(ben, g.id, {
        fromMember: b,
        toMember: a,
        cents: 500,
        date: "2026-01-02",
      });
      expect(listActivity(ana).map((x) => x.href)).toEqual([
        `/payments/${p.id}`,
        `/expenses/${e.id}`,
      ]);
      deleteExpense(ana, e.id);
      deletePayment(ana, p.id);
      expect(listActivity(ana).map((x) => x.href)).toEqual([
        null,
        null,
        null,
        null,
      ]);
    }));
});

describe("payment detail", () => {
  it("says who paid whom and who recorded it, for group members only", () =>
    setup(async (fx) => {
      const { ana, ben, cy, eve, g, a, b } = house(fx);
      const p = recordPayment(cy, g.id, {
        fromMember: b,
        toMember: a,
        cents: 500,
        date: "2026-01-02",
        note: "cash",
      });
      expect(getPayment(ana, p.id)).toMatchObject({
        fromName: "Ben",
        toName: "Ana",
        cents: 500,
        date: "2026-01-02",
        note: "cash",
        recordedBy: "Cy",
        canEdit: true,
      });
      expect(getPayment(cy, p.id).canEdit).toBe(true);
      expect(status(() => getPayment(eve, p.id))).toBe(404);
      deletePayment(ben, p.id);
      expect(status(() => getPayment(ana, p.id))).toBe(404);
    }));

  it("is read only for a member who neither recorded nor is in it", () =>
    setup(async (fx) => {
      const { ana, cy, g, a, b } = house(fx);
      const p = recordPayment(ana, g.id, {
        fromMember: b,
        toMember: a,
        cents: 500,
        date: "2026-01-02",
      });
      expect(getPayment(cy, p.id).canEdit).toBe(false);
    }));
});
