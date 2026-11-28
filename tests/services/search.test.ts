import { describe, expect, it } from "vitest";
import {
  createExpense,
  deleteExpense,
  searchExpenses,
} from "../../src/services/expenses.ts";
import { createGroup } from "../../src/services/groups.ts";
import { addMember } from "../../src/services/members.ts";
import { setup, simpleExpense } from "../helpers.ts";

describe("expense search", () => {
  it("finds titles in the member's groups only, newest first", () =>
    setup(async ({ as }) => {
      const ana = as("ana@example.com");
      const ben = as("ben@example.com");
      const eve = as("eve@example.com");
      const [a, b] = [ana.user.memberId, ben.user.memberId];
      const house = createGroup(ana, { name: "House", emoji: "🏠" });
      addMember(ana, house.id, { email: "ben@example.com" });
      const trip = createGroup(ana, { name: "Trip" });
      const evesOwn = createGroup(eve, { name: "Eve's" });

      const old = createExpense(
        ana,
        house.id,
        simpleExpense("Dinner out", 3000, a, [a, b], "2026-01-01"),
      );
      const recent = createExpense(
        ana,
        trip.id,
        simpleExpense("Late DINNER", 2000, a, [a], "2026-02-01"),
      );
      createExpense(
        eve,
        evesOwn.id,
        simpleExpense("Dinner", 1000, eve.user.memberId, [eve.user.memberId]),
      );
      createExpense(ana, house.id, simpleExpense("Rent", 9000, a, [a, b]));

      expect(searchExpenses(ana, "dinner")).toEqual([
        {
          id: recent.id,
          groupId: trip.id,
          groupName: "Trip",
          title: "Late DINNER",
          date: "2026-02-01",
          totalCents: 2000,
        },
        {
          id: old.id,
          groupId: house.id,
          groupName: "🏠 House",
          title: "Dinner out",
          date: "2026-01-01",
          totalCents: 3000,
        },
      ]);
      // Ben is only in House; Eve sees only her own group.
      expect(searchExpenses(ben, "dinner").map((e) => e.id)).toEqual([old.id]);
      expect(searchExpenses(eve, "dinner out")).toEqual([]);
      expect(searchExpenses(ana, "  ")).toEqual([]);
      expect(searchExpenses(ana, "dinner", 1)).toHaveLength(1);
      // Narrowed to one group, and never to someone else's.
      expect(
        searchExpenses(ana, "dinner", 20, house.id).map((e) => e.id),
      ).toEqual([old.id]);
      expect(() => searchExpenses(ana, "dinner", 20, evesOwn.id)).toThrow();

      deleteExpense(ana, old.id);
      expect(searchExpenses(ben, "dinner")).toEqual([]);
    }));

  it("treats % and _ as plain characters", () =>
    setup(async ({ as }) => {
      const ana = as("ana@example.com");
      const a = ana.user.memberId;
      const g = createGroup(ana, { name: "House" });
      const pct = createExpense(
        ana,
        g.id,
        simpleExpense("50% off", 100, a, [a]),
      );
      createExpense(ana, g.id, simpleExpense("500 off", 100, a, [a]));
      const under = createExpense(ana, g.id, simpleExpense("a_b", 100, a, [a]));
      createExpense(ana, g.id, simpleExpense("axb", 100, a, [a]));
      expect(searchExpenses(ana, "0%").map((e) => e.id)).toEqual([pct.id]);
      expect(searchExpenses(ana, "a_b").map((e) => e.id)).toEqual([under.id]);
      expect(searchExpenses(ana, "%")).toHaveLength(1);
    }));
});
