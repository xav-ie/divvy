import { afterEach, describe, expect, it, vi } from "vitest";
import { MIGRATIONS, migrate } from "../../src/db/migrate.ts";
import { all, run } from "../../src/db/rows.ts";
import { dueMonths, nextDueDate } from "../../src/domain/recurring.ts";
import { listActivity } from "../../src/services/activity.ts";
import { ServiceError } from "../../src/services/errors.ts";
import {
  createExpense,
  deleteExpense,
  getExpense,
  listExpenses,
  restoreExpense,
} from "../../src/services/expenses.ts";
import { createGroup } from "../../src/services/groups.ts";
import { addMember } from "../../src/services/members.ts";
import { pushesSettled, subscribe } from "../../src/services/notifications.ts";
import {
  addDue,
  createRecurring,
  deleteRecurring,
  duePrefill,
  listDue,
  listRecurring,
  remindDue,
  skipDue,
  updateRecurring,
} from "../../src/services/recurring.ts";
import { setup, simpleExpense, withDb, type Setup } from "../helpers.ts";

function house({ db, as }: Setup) {
  const ana = as("ana@example.com");
  const ben = as("ben@example.com");
  const group = createGroup(ana, { name: "House", emoji: "🏠" });
  addMember(ana, group.id, { email: "ben@example.com" });
  const cy = addMember(ana, group.id, { name: "Cy" });
  const a = ana.user.memberId;
  const b = ben.user.memberId;
  return { db, as, ana, ben, cy, group, a, b };
}

function message(fn: () => unknown): string {
  try {
    fn();
    return "ok";
  } catch (e) {
    if (e instanceof ServiceError) return `${e.status} ${e.message}`;
    throw e;
  }
}

const rentInput = (a: number, b: number) => ({
  title: "Rent",
  dayOfMonth: 5,
  amountCents: 240000,
  split: { [a]: 1, [b]: 1 },
  payerMemberId: a,
});

describe("dueMonths", () => {
  const t = { dayOfMonth: 5, startsMonth: "2026-03", paused: false };
  const none = new Set<string>();

  it("is due from its day, never before, and stays due", () => {
    expect(dueMonths(t, none, "2026-03-04")).toEqual([]);
    expect(dueMonths(t, none, "2026-03-05")).toEqual(["2026-03"]);
    expect(dueMonths(t, none, "2026-03-31")).toEqual(["2026-03"]);
    expect(dueMonths(t, none, "2026-04-04")).toEqual(["2026-03"]);
    expect(dueMonths(t, none, "2026-04-05")).toEqual(["2026-03", "2026-04"]);
  });

  it("crosses year boundaries and ignores months before its first", () => {
    const dec = { dayOfMonth: 28, startsMonth: "2026-12", paused: false };
    expect(dueMonths(dec, none, "2026-11-30")).toEqual([]);
    expect(dueMonths(dec, none, "2027-01-28")).toEqual(["2026-12", "2027-01"]);
    expect(
      dueMonths({ ...dec, startsMonth: null }, none, "2027-01-28"),
    ).toEqual(["2027-01"]);
  });

  it("drops handled months (added or skipped) and everything while paused", () => {
    expect(dueMonths(t, new Set(["2026-03", "2026-05"]), "2026-05-20")).toEqual(
      ["2026-04"],
    );
    expect(dueMonths({ ...t, paused: true }, none, "2026-05-20")).toEqual([]);
  });

  it("knows the next due date", () => {
    expect(nextDueDate(t, none, "2026-03-04")).toBe("2026-03-05");
    expect(nextDueDate(t, none, "2026-03-05")).toBe("2026-04-05");
    expect(nextDueDate(t, new Set(["2026-04"]), "2026-03-06")).toBe(
      "2026-05-05",
    );
    expect(
      nextDueDate({ ...t, startsMonth: "2026-06" }, none, "2026-03-01"),
    ).toBe("2026-06-05");
    expect(nextDueDate({ ...t, dayOfMonth: 1 }, none, "2026-12-15")).toBe(
      "2027-01-01",
    );
  });
});

describe("repeating bills", () => {
  it("are due from this month on their day, across groups, until handled", () =>
    setup(async (fx) => {
      const { ana, ben, group, a, b } = house(fx);
      const rent = createRecurring(
        ana,
        group.id,
        rentInput(a, b),
        "2026-03-10",
      );
      // Created after its day: this month is due right away.
      expect(rent).toMatchObject({
        startsMonth: "2026-03",
        status: "due",
        due: ["2026-03"],
      });
      expect(listDue(ben, undefined, "2026-04-06")).toEqual([
        {
          recurringId: rent.id,
          groupId: group.id,
          title: "Rent",
          amountCents: 240000,
          month: "2026-03",
          date: "2026-03-05",
        },
        expect.objectContaining({ month: "2026-04", date: "2026-04-05" }),
      ]);
      expect(listExpenses(ana, group.id)).toEqual([]);
      expect(listActivity(ana)[0]!.sentence).toBe(
        'You added the repeating bill "Rent"',
      );
    }));

  it("adds a due month as an expense, marks it handled and keeps the amount", () =>
    setup(async (fx) => {
      const { ana, ben, group, a, b } = house(fx);
      const rent = createRecurring(
        ana,
        group.id,
        rentInput(a, b),
        "2026-03-01",
      );
      const e = addDue(
        ben,
        rent.id,
        { month: "2026-03" },
        undefined,
        "2026-03-07",
      );
      expect(getExpense(ana, e.id)).toMatchObject({
        title: "Rent",
        date: "2026-03-05",
        totalCents: 240000,
        recurringId: rent.id,
        recurringMonth: "2026-03",
        createdBy: ben.user.id,
        payers: { [a]: 240000 },
        shares: { [a]: 120000, [b]: 120000 },
      });
      expect(listDue(ana, group.id, "2026-03-07")).toEqual([]);
      expect(listActivity(ana)[0]!.sentence).toBe(
        'Ben added "Rent" for March 2026 ($2,400.00)',
      );
      // A handled month can't be entered twice.
      expect(
        message(() =>
          addDue(ana, rent.id, { month: "2026-03" }, undefined, "2026-03-08"),
        ),
      ).toBe('400 "Rent" is already added or skipped for March 2026');
      expect(
        message(() =>
          addDue(ana, rent.id, { month: "2026-04" }, undefined, "2026-04-04"),
        ),
      ).toBe(`400 "Rent" isn't due for April 2026`);
    }));

  it("updates the usual amount to what was saved, from the form or an override", () =>
    setup(async (fx) => {
      const { ana, group, a, b } = house(fx);
      const power = createRecurring(
        ana,
        group.id,
        { ...rentInput(a, b), title: "Electric", amountCents: 9000 },
        "2026-03-01",
      );
      // The form saved its own expense (different amount and date).
      addDue(
        ana,
        power.id,
        { month: "2026-03" },
        simpleExpense("Electric", 11234, a, [a, b], "2026-03-09"),
        "2026-03-10",
      );
      expect(listRecurring(ana, group.id, "2026-03-10")[0]!.amountCents).toBe(
        11234,
      );
      const april = addDue(
        ana,
        power.id,
        { month: "2026-04", amountCents: 8001 },
        undefined,
        "2026-04-05",
      );
      // Leftover cent to the template's creator.
      expect(april.shares).toEqual({ [a]: 4001, [b]: 4000 });
      expect(listRecurring(ana, group.id, "2026-04-05")[0]!.amountCents).toBe(
        8001,
      );
      expect(duePrefill(ana, power.id, "2026-05", "2026-05-05")).toMatchObject({
        month: "2026-05",
        expense: {
          title: "Electric",
          date: "2026-05-05",
          items: [{ unitCents: 8001, splitType: "equal" }],
          payers: { [a]: 8001 },
          creatorMemberId: a,
        },
      });
    }));

  it("skips a month, logging it, and refuses months that aren't due", () =>
    setup(async (fx) => {
      const { ana, ben, group, a, b } = house(fx);
      const rent = createRecurring(
        ana,
        group.id,
        rentInput(a, b),
        "2026-03-01",
      );
      expect(skipDue(ben, rent.id, { month: "2026-03" }, "2026-03-05")).toEqual(
        { month: "2026-03" },
      );
      expect(listDue(ana, group.id, "2026-03-06")).toEqual([]);
      expect(listExpenses(ana, group.id)).toEqual([]);
      expect(listActivity(ana)[0]!.sentence).toBe(
        'Ben skipped "Rent" for March 2026',
      );
      expect(
        message(() =>
          skipDue(ben, rent.id, { month: "2026-03" }, "2026-03-06"),
        ),
      ).toBe('400 "Rent" is already added or skipped for March 2026');
      expect(
        message(() =>
          skipDue(ben, rent.id, { month: "2026-02" }, "2026-03-06"),
        ),
      ).toBe(`400 "Rent" isn't due for February 2026`);
      expect(
        message(() => skipDue(ben, rent.id, { month: "March" }, "2026-03-06")),
      ).toBe("400 month: Months must look like 2026-01");
    }));

  it("comes due again when its expense is deleted, and restore checks the month", () =>
    setup(async (fx) => {
      const { ana, group, a, b } = house(fx);
      const rent = createRecurring(
        ana,
        group.id,
        rentInput(a, b),
        "2026-03-01",
      );
      const first = addDue(
        ana,
        rent.id,
        { month: "2026-03" },
        undefined,
        "2026-03-05",
      );
      deleteExpense(ana, first.id);
      expect(listDue(ana, group.id, "2026-03-06").map((d) => d.month)).toEqual([
        "2026-03",
      ]);
      restoreExpense(ana, first.id);
      expect(listDue(ana, group.id, "2026-03-06")).toEqual([]);

      deleteExpense(ana, first.id);
      const again = addDue(
        ana,
        rent.id,
        { month: "2026-03" },
        undefined,
        "2026-03-06",
      );
      let err: unknown;
      try {
        restoreExpense(ana, first.id);
      } catch (e) {
        err = e;
      }
      expect(err).toMatchObject({
        status: 409,
        data: { existingExpenseId: again.id },
      });
    }));

  it("isn't due while paused, and resuming starts from that month", () =>
    setup(async (fx) => {
      const { ana, group, a, b } = house(fx);
      const rent = createRecurring(
        ana,
        group.id,
        rentInput(a, b),
        "2026-03-01",
      );
      updateRecurring(ana, rent.id, { paused: true }, "2026-03-02");
      expect(listDue(ana, group.id, "2026-05-10")).toEqual([]);
      expect(
        message(() =>
          addDue(ana, rent.id, { month: "2026-03" }, undefined, "2026-05-10"),
        ),
      ).toBe('400 "Rent" is paused');
      const resumed = updateRecurring(
        ana,
        rent.id,
        { paused: false },
        "2026-05-10",
      );
      expect(resumed).toMatchObject({
        startsMonth: "2026-05",
        due: ["2026-05"],
      });
    }));

  it("refuses a form for another group", () =>
    setup(async (fx) => {
      const { ana, group, a, b } = house(fx);
      const other = createGroup(ana, { name: "Trip" });
      const rent = createRecurring(
        ana,
        group.id,
        rentInput(a, b),
        "2026-03-01",
      );
      expect(
        message(() =>
          addDue(
            ana,
            rent.id,
            { month: "2026-03" },
            simpleExpense("Rent", 100, a, [a], "2026-03-05"),
            "2026-03-05",
            other.id,
          ),
        ),
      ).toBe("400 That repeating bill belongs to another group");
    }));
});

describe("permissions on repeating bills", () => {
  it("checks members and permissions", () =>
    setup(async (fx) => {
      const { as, ana, ben, cy, group, a, b } = house(fx);
      const t = createRecurring(
        ben,
        group.id,
        {
          title: "Water",
          dayOfMonth: 2,
          amountCents: 500,
          split: { [a]: 1, [cy.id]: 1 },
          payerMemberId: b,
        },
        "2026-02-01",
      );
      expect(
        message(() =>
          createRecurring(
            ana,
            group.id,
            { ...rentInput(a, b), dayOfMonth: 29 },
            "2026-02-01",
          ),
        ),
      ).toBe("400 dayOfMonth: Pick a day from 1 to 28");
      expect(
        message(() =>
          createRecurring(
            ana,
            group.id,
            { ...rentInput(a, b), amountCents: undefined } as never,
            "2026-02-01",
          ),
        ),
      ).toBe("400 amountCents: Enter the usual amount");
      expect(
        message(() =>
          createRecurring(
            ana,
            group.id,
            { ...rentInput(a, b), split: { 9999: 1 } },
            "2026-02-01",
          ),
        ),
      ).toBe("400 Everyone on a repeating bill must be in the group");
      // Group creator and template creator may edit; nobody outside sees it.
      expect(updateRecurring(ana, t.id, { title: "Water bill" }).title).toBe(
        "Water bill",
      );
      expect(
        message(() => listRecurring(as("eve@example.com"), group.id)),
      ).toBe("404 Group not found");
      expect(
        message(() =>
          skipDue(as("eve@example.com"), t.id, { month: "2026-02" }),
        ),
      ).toBe("404 Group not found");
      deleteRecurring(ben, t.id);
      expect(listRecurring(ana, group.id)).toEqual([]);
    }));

  it("lets any member add or skip, but only owners edit", () =>
    setup(async (fx) => {
      const { ana, ben, group, a, b } = house(fx);
      const t = createRecurring(ana, group.id, rentInput(a, b), "2026-02-01");
      expect(message(() => deleteRecurring(ben, t.id))).toMatch(/^403 /);
      expect(
        message(() =>
          addDue(ben, t.id, { month: "2026-02" }, undefined, "2026-02-05"),
        ),
      ).toBe("ok");
    }));

  it("refuses to remove a member a template references, naming it", () =>
    setup(async (fx) => {
      const { removeMember } = await import("../../src/services/members.ts");
      const { ana, cy, group, a } = house(fx);
      const t = createRecurring(
        ana,
        group.id,
        { ...rentInput(a, cy.id), title: "Water" },
        "2026-02-01",
      );
      expect(message(() => removeMember(ana, group.id, cy.id))).toBe(
        '409 Cy is on repeating bill "Water"; edit or delete it first',
      );
      updateRecurring(ana, t.id, { split: { [a]: 1 } });
      expect(message(() => removeMember(ana, group.id, cy.id))).toBe("ok");
    }));
});

/** Answer every push with 201, recording where each went. */
function pushService() {
  const sent: string[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    sent.push(String(input instanceof Request ? input.url : input));
    return new Response(null, { status: 201 });
  });
  return sent;
}

async function device(endpoint: string) {
  const pair = (await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveBits"],
  )) as CryptoKeyPair;
  const raw = (await crypto.subtle.exportKey(
    "raw",
    pair.publicKey,
  )) as ArrayBuffer;
  return {
    endpoint,
    keys: {
      p256dh: Buffer.from(raw).toString("base64url"),
      auth: Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString(
        "base64url",
      ),
    },
  };
}

afterEach(() => vi.restoreAllMocks());

describe("the daily job", () => {
  it("never creates expenses and pushes the payer once per due month", () =>
    setup(async (fx) => {
      const { db, ana, ben, group, a, b } = house(fx);
      subscribe(ana, await device("https://push.example.com/ana"));
      subscribe(ben, await device("https://push.example.com/ben"));
      const sent = pushService();
      const rent = createRecurring(
        ana,
        group.id,
        rentInput(a, b),
        "2026-03-01",
      );
      // Ben pays this one.
      createRecurring(
        ana,
        group.id,
        { ...rentInput(a, b), title: "Internet", payerMemberId: b },
        "2026-03-01",
      );

      expect(remindDue(db, "2026-03-04")).toEqual([]);
      const march = remindDue(db, "2026-03-05");
      expect(march.map((r) => [r.title, r.month])).toEqual([
        ["Internet", "2026-03"],
        ["Rent", "2026-03"],
      ]);
      await pushesSettled();
      expect(sent.sort()).toEqual([
        "https://push.example.com/ana",
        "https://push.example.com/ben",
      ]);

      // Later runs the same month say nothing more.
      sent.length = 0;
      expect(remindDue(db, "2026-03-20")).toEqual([]);
      // Next month: one more push each; the old month still waits silently.
      skipDue(ben, rent.id, { month: "2026-03" }, "2026-03-20");
      expect(remindDue(db, "2026-04-06").map((r) => r.month)).toEqual([
        "2026-04",
        "2026-04",
      ]);
      await pushesSettled();
      expect(sent).toHaveLength(2);
      expect(listExpenses(ana, group.id)).toEqual([]);
      expect(listDue(ana, group.id, "2026-04-06").map((d) => d.month)).toEqual([
        "2026-03",
        "2026-04",
        "2026-04",
      ]);
    }));

  it("sends several pushes when several months came due at once, honoring the switch", () =>
    setup(async (fx) => {
      const { db, ana, group, a, b } = house(fx);
      const { updateNotifyPrefs } =
        await import("../../src/services/notifications.ts");
      subscribe(ana, await device("https://push.example.com/ana"));
      const sent = pushService();
      createRecurring(ana, group.id, rentInput(a, b), "2026-03-01");
      expect(remindDue(db, "2026-05-05").map((r) => r.month)).toEqual([
        "2026-03",
        "2026-04",
        "2026-05",
      ]);
      await pushesSettled();
      expect(sent).toHaveLength(3);

      updateNotifyPrefs(ana, { expenses: false });
      sent.length = 0;
      expect(remindDue(db, "2026-06-05")).toHaveLength(1);
      await pushesSettled();
      expect(sent).toEqual([]);
    }));
});

describe("migration 017", () => {
  it("keeps templates and counts months they already billed as handled", () =>
    withDb(async (db) => {
      const upto = Object.fromEntries(
        Object.entries(MIGRATIONS).filter(([f]) => f < "017"),
      );
      migrate(db, upto);
      db.sql.exec(`
        INSERT INTO users (id, email, name) VALUES (1, 'ana@example.com', 'Ana');
        INSERT INTO members (id, user_id, name, placeholder) VALUES (10, 1, 'Ana', 0);
        INSERT INTO groups (id, name, created_by) VALUES (100, 'Flat', 1);
        INSERT INTO group_members (group_id, member_id) VALUES (100, 10);
        INSERT INTO recurring (id, group_id, title, day_of_month, amount_cents, split, payer_member, created_by,
          last_month, starts_month, manual_month) VALUES
          (1, 100, 'Rent', 1, 1000, '{"10":1}', 10, 1, '2026-10', '2026-08', NULL),
          (2, 100, 'Water', 1, 500, '{"10":1}', 10, 1, '2026-09', '2026-08', '2026-10'),
          (3, 100, 'Old', 1, 700, '{"10":1}', 10, 1, '2026-10', NULL, NULL);
        INSERT INTO expenses (id, group_id, title, date, total_cents, created_by, recurring_id) VALUES
          (1000, 100, 'Rent', '2026-10-01', 1000, 1, 1),
          (1001, 100, 'Rent', '2026-09-01', 1000, 1, 1);
      `);
      migrate(db);
      const ana = {
        db,
        user: { id: 1, email: "ana@example.com", name: "Ana", memberId: 10 },
      } as never;
      const rows = listRecurring(ana, 100, "2026-11-02").map((t) => [
        t.title,
        t.amountCents,
        t.due,
      ]);
      // Water's October bill was deleted, so October is still due.
      expect(rows).toEqual([
        ["Old", 700, ["2026-11"]],
        ["Rent", 1000, ["2026-11"]],
        ["Water", 500, ["2026-10", "2026-11"]],
      ]);
      expect(
        all(db, "SELECT id, recurring_month FROM expenses ORDER BY id"),
      ).toEqual([
        { id: 1000, recurring_month: "2026-10" },
        { id: 1001, recurring_month: "2026-09" },
      ]);
      // Months billed before the migration stay handled even if deleted.
      run(db, "UPDATE expenses SET deleted_at = 'x' WHERE id = 1000");
      expect(
        listRecurring(ana, 100, "2026-11-02").find((t) => t.title === "Rent")!
          .due,
      ).toEqual(["2026-11"]);
    }));
});

describe("migration 015", () => {
  it("drops amount-less templates without bills and pauses the ones with bills", () =>
    setup(async (fx) => {
      const { db, ana, group, a, b } = house(fx);
      const make = (title: string) =>
        createRecurring(
          ana,
          group.id,
          { ...rentInput(a, b), title, dayOfMonth: 1, amountCents: 500 },
          "2026-03-01",
        );
      const unused = make("Gas");
      const used = make("Power");
      make("Rent");
      addDue(ana, used.id, { month: "2026-03" }, undefined, "2026-03-02");
      createExpense(ana, group.id, simpleExpense("x", 1, a, [a]));
      run(
        db,
        "UPDATE recurring SET amount_cents = NULL WHERE id IN (?, ?)",
        unused.id,
        used.id,
      );

      db.sql.exec(MIGRATIONS["015_fixed_recurring.sql"]!);
      const rows = listRecurring(ana, group.id, "2026-03-05").map((t) => [
        t.title,
        t.paused,
        t.amountCents,
      ]);
      expect(rows).toEqual([
        ["Power (varied; add as expenses)", true, 1],
        ["Rent", false, 500],
      ]);
    }));
});
