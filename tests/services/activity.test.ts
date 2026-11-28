import { describe, expect, it } from "vitest";
import { listActivity } from "../../src/services/activity.ts";
import { ServiceError } from "../../src/services/errors.ts";
import { run } from "../../src/db/rows.ts";
import {
  createExpense,
  deleteExpense,
  restoreExpense,
} from "../../src/services/expenses.ts";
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

function house({ db, as }: Setup) {
  const ana = as("ana@example.com");
  const ben = as("ben@example.com");
  const cy = as("cy@example.com");
  const eve = as("eve@example.com");
  const g = createGroup(ana, { name: "House" });
  addMember(ana, g.id, { email: "ben@example.com" });
  addMember(ana, g.id, { email: "cy@example.com" });
  const [a, b] = [ana.user.memberId, ben.user.memberId];
  return { db, ana, ben, cy, eve, g, a, b };
}

describe("activity links", () => {
  it("links entries to their live expense or payment, and deleted ones to Recently deleted", () =>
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
      expect(listActivity(ana).map((x) => x.href)).toEqual(
        Array(4).fill("/activity?deleted=1"),
      );
      // In Recently deleted itself they carry Restore instead of a link.
      expect(listActivity(ana, { deleted: true }).map((x) => x.href)).toEqual([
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

describe("activity paging", () => {
  it("pages back from a cursor with no gaps or repeats, across groups", () =>
    setup(async (fx) => {
      const { db, ana, ben, g, a } = house(fx);
      const other = createGroup(ana, { name: "Trip" });
      for (let i = 1; i <= 5; i++)
        createExpense(
          ana,
          i % 2 ? g.id : other.id,
          simpleExpense(`E${i}`, 100 * i, a, [a]),
        );
      const all = listActivity(ana).map((x) => x.id);
      expect(all).toHaveLength(5);
      const first = listActivity(ana, { limit: 2 });
      const second = listActivity(ana, { limit: 2, before: first.at(-1)!.id });
      const third = listActivity(ana, { limit: 2, before: second.at(-1)!.id });
      expect([...first, ...second, ...third].map((x) => x.id)).toEqual(all);
      expect(third).toHaveLength(1);
      expect(listActivity(ana, { before: third[0]!.id })).toEqual([]);

      // Order is by time, then id: the cursor follows it, not the id alone.
      const newest = all[0]!;
      run(
        db,
        "UPDATE audit SET created = '2000-01-01T00:00:00.000Z' WHERE id = ?",
        newest,
      );
      const page1 = listActivity(ana, { limit: 4 });
      expect(page1.map((x) => x.id)).not.toContain(newest);
      expect(
        listActivity(ana, { before: page1.at(-1)!.id }).map((x) => x.id),
      ).toEqual([newest]);

      // A group filter pages within that group only, and needs membership.
      const inGroup = listActivity(ana, { groupId: g.id, limit: 1 });
      const rest = listActivity(ana, { groupId: g.id, before: inGroup[0]!.id });
      expect(rest.length).toBeGreaterThan(0);
      expect(rest.every((x) => x.groupId === g.id)).toBe(true);
      expect(status(() => listActivity(ben, { groupId: other.id }))).toBe(404);
    }));
});

describe("recently deleted and restore eligibility", () => {
  it("lists only deletes still in effect, restorable by whoever could delete", () =>
    setup(async (fx) => {
      const { db, ana, ben, cy, g, a, b } = house(fx);
      createExpense(ana, g.id, simpleExpense("Kept", 1000, a, [a, b]));
      const back = createExpense(
        ana,
        g.id,
        simpleExpense("Back", 1000, a, [a, b]),
      );
      const gone = createExpense(
        ana,
        g.id,
        simpleExpense("Gone", 1000, a, [a, b]),
      );
      const p = recordPayment(ben, g.id, {
        fromMember: b,
        toMember: a,
        cents: 500,
        date: "2026-01-02",
      });
      deleteExpense(ana, back.id);
      restoreExpense(ana, back.id);
      deleteExpense(ana, gone.id);
      deletePayment(ben, p.id);

      const deleted = listActivity(ana, { deleted: true });
      expect(deleted.map((x) => [x.entity, x.entityId])).toEqual([
        ["payment", p.id],
        ["expense", gone.id],
      ]);
      expect(deleted.every((x) => x.restorable && x.restoreUntil)).toBe(true);

      // The full feed marks the same entries; a delete since undone is not restorable.
      const feed = listActivity(ana);
      expect(feed.filter((x) => x.restorable).map((x) => x.id)).toEqual(
        deleted.map((x) => x.id),
      );
      expect(
        feed.find((x) => x.action === "delete" && x.entityId === back.id),
      ).toMatchObject({ restorable: false, restoreUntil: null });

      // Cy neither added "Gone" nor is in the payment: listed, not restorable.
      expect(
        listActivity(cy, { deleted: true }).map((x) => [
          x.entityId,
          x.restorable,
        ]),
      ).toEqual([
        [p.id, false],
        [gone.id, false],
      ]);

      // Past RESTORE_DAYS it stays listed with its deadline, but can't be restored.
      run(
        db,
        "UPDATE expenses SET deleted_at = '2020-01-01T00:00:00.000Z' WHERE id = ?",
        gone.id,
      );
      expect(
        listActivity(ana, { deleted: true }).find(
          (x) => x.entityId === gone.id,
        ),
      ).toMatchObject({
        restorable: false,
        restoreUntil: "2020-01-08T00:00:00.000Z",
      });
    }));
});
