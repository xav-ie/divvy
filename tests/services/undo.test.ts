import { describe, expect, it } from "vitest";
import { listActivity, undoAudit } from "../../src/services/activity.ts";
import { homeSummary } from "../../src/services/balances.ts";
import { ServiceError } from "../../src/services/errors.ts";
import {
  createExpense,
  deleteExpense,
  getExpense,
  restoreExpense,
  updateExpense,
} from "../../src/services/expenses.ts";
import { createGroup } from "../../src/services/groups.ts";
import { addMember } from "../../src/services/members.ts";
import { all } from "../../src/db/rows.ts";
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
  const [a, b, c] = [ana.user.memberId, ben.user.memberId, cy.user.memberId];
  const e = createExpense(ana, g.id, simpleExpense("Pizza", 2000, a, [a, b]));
  return { db, ana, ben, cy, eve, g, a, b, c, e };
}

/** The newest activity entry, as `ctx` sees it. */
const newest = (ctx: Parameters<typeof listActivity>[0]) =>
  listActivity(ctx)[0]!;

describe("undoing an expense edit", () => {
  it("puts back every field the edit replaced and logs an undo", () =>
    setup(async (fx) => {
      const { db, ana, g, a, b, c, e } = house(fx);
      const before = getExpense(ana, e.id);
      updateExpense(ana, e.id, {
        ...simpleExpense("Pizza and wings", 3300, b, [a, b, c], "2026-01-02"),
        notes: "Friday",
      });
      const edit = newest(ana);
      expect(edit).toMatchObject({ action: "update", undoable: true });

      const back = undoAudit(ana, edit.id);
      const { updated: _u, ...was } = before;
      expect(back).toMatchObject(was);
      expect(homeSummary(ana).people.map((p) => p.sentence)).toEqual([
        "Ben owes you $10.00",
      ]);
      expect(newest(ana)).toMatchObject({
        action: "undo",
        entity: "expense",
        entityId: e.id,
        groupId: g.id,
        sentence: 'You undid an edit to "Pizza" ($20.00)',
        undoable: false,
      });
      expect(
        all(db, "SELECT previous FROM audit WHERE action = 'undo'"),
      ).toEqual([{ previous: null }]);
      // The edit itself is no longer the latest change, so it stays done.
      expect(listActivity(ana)[1]).toMatchObject({
        id: edit.id,
        undoable: false,
      });
      expect(status(() => undoAudit(ana, edit.id))).toBe(409);
    }));

  it("only undoes the latest change to the expense", () =>
    setup(async (fx) => {
      const { ana, a, b, e } = house(fx);
      updateExpense(ana, e.id, simpleExpense("Pizza", 2400, a, [a, b]));
      const first = newest(ana);
      updateExpense(ana, e.id, simpleExpense("Pizza", 2600, a, [a, b]));
      const second = newest(ana);
      expect(listActivity(ana)[1]).toMatchObject({
        id: first.id,
        undoable: false,
      });
      expect(() => undoAudit(ana, first.id)).toThrow(
        "That expense changed again since; only its latest edit can be undone",
      );
      expect(getExpense(ana, e.id).totalCents).toBe(2600);
      expect(undoAudit(ana, second.id).totalCents).toBe(2400);

      // A delete (and a restore after it) also count as changes since.
      updateExpense(ana, e.id, simpleExpense("Pizza", 2800, a, [a, b]));
      const third = newest(ana);
      deleteExpense(ana, e.id);
      expect(status(() => undoAudit(ana, third.id))).toBe(409);
      restoreExpense(ana, e.id);
      expect(status(() => undoAudit(ana, third.id))).toBe(409);
      expect(getExpense(ana, e.id).totalCents).toBe(2800);
    }));

  it("is for whoever may edit the expense now", () =>
    setup(async (fx) => {
      const { ana, ben, cy, eve, a, b, e } = house(fx);
      updateExpense(ana, e.id, simpleExpense("Pizza", 2400, a, [a, b]));
      const edit = newest(ana);
      // Cy is in the group but neither added nor paid it.
      expect(newest(cy)).toMatchObject({ id: edit.id, undoable: false });
      expect(() => undoAudit(cy, edit.id)).toThrow(
        "Only the person who added this expense or someone who paid it can undo its edits",
      );
      expect(status(() => undoAudit(eve, edit.id))).toBe(404);
      expect(getExpense(ana, e.id).totalCents).toBe(2400);
      // Ben neither, until an edit makes him the payer: then he may edit it.
      expect(newest(ben)).toMatchObject({ id: edit.id, undoable: false });
      updateExpense(ana, e.id, simpleExpense("Pizza", 2400, b, [a, b]));
      const paidByBen = newest(ben);
      expect(paidByBen.undoable).toBe(true);
      expect(undoAudit(ben, paidByBen.id).payers).toEqual({ [a]: 2400 });
    }));

  it("refuses entries that aren't expense edits", () =>
    setup(async (fx) => {
      const { ana, e } = house(fx);
      const created = newest(ana);
      expect(created).toMatchObject({ action: "create", undoable: false });
      expect(() => undoAudit(ana, created.id)).toThrow(
        "Only an edit to an expense can be undone",
      );
      expect(status(() => undoAudit(ana, 99999))).toBe(404);
      expect(getExpense(ana, e.id).title).toBe("Pizza");
    }));
});
