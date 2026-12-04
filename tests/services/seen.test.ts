import { afterEach, describe, expect, it, vi } from "vitest";
import { createExpense } from "../../src/services/expenses.ts";
import { createGroup, getGroup } from "../../src/services/groups.ts";
import { addMember } from "../../src/services/members.ts";
import {
  pushesSettled,
  reportNudge,
  subscribe,
  unsubscribe,
  updateNotifyPrefs,
} from "../../src/services/notifications.ts";
import { reportSeen, viewExpense } from "../../src/services/seen.ts";
import { ServiceError } from "../../src/services/errors.ts";
import { setup, simpleExpense, type Setup } from "../helpers.ts";

const key = { p256dh: "BKey", auth: "auth" };

function house({ as }: Setup) {
  vi.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(null, { status: 201 }),
  );
  const ana = as("ana@example.com");
  const ben = as("ben@example.com");
  const cy = as("cy@example.com");
  const dee = as("dee@example.com");
  const group = createGroup(ana, { name: "House" });
  for (const email of ["ben@example.com", "cy@example.com", "dee@example.com"])
    addMember(ana, group.id, { email });
  const pat = addMember(ana, group.id, { name: "Pat" });
  subscribe(ben, { endpoint: "https://push.example.com/ben", keys: key });
  subscribe(cy, { endpoint: "https://push.example.com/cy", keys: key });
  updateNotifyPrefs(cy, { expenses: false });
  const expense = createExpense(
    ana,
    group.id,
    simpleExpense("Groceries", 4000, ana.user.memberId, [
      ana.user.memberId,
      ben.user.memberId,
      cy.user.memberId,
      pat.id,
    ]),
  );
  return { ana, ben, cy, dee, group, expense };
}

afterEach(() => vi.restoreAllMocks());

describe("seen", () => {
  it("lists everyone else with an account on the expense, with their notifications and nothing seen yet", () =>
    setup(async (t) => {
      const { ana, ben, cy, expense } = house(t);
      await pushesSettled();
      expect(viewExpense(ana, expense.id).seen).toEqual([
        {
          memberId: ben.user.memberId,
          name: "Ben",
          notifications: true,
          notificationStatus: { status: "on" },
          deliveredAt: null,
          openedAt: null,
          viewedAt: null,
        },
        {
          memberId: cy.user.memberId,
          name: "Cy",
          notifications: false,
          notificationStatus: { status: "off" },
          deliveredAt: null,
          openedAt: null,
          viewedAt: null,
        },
      ]);
    }));

  it("keeps the first delivery, tap and view; a tap means it was delivered", () =>
    setup(async (t) => {
      const { ana, ben, cy, dee, expense } = house(t);
      await pushesSettled();
      reportSeen(ben, expense.id, { event: "opened" });
      viewExpense(ben, expense.id);
      viewExpense(dee, expense.id);
      const first = viewExpense(ana, expense.id).seen[0]!;
      expect(first.deliveredAt).toBe(first.openedAt);
      expect(first.viewedAt).toMatch(/^\d{4}-\d\d-\d\dT/);
      await new Promise((r) => setTimeout(r, 5));
      reportSeen(ben, expense.id, { event: "delivered" });
      reportSeen(ben, expense.id, { event: "opened" });
      reportSeen(ben, expense.id, { event: "viewed" });
      expect(viewExpense(cy, expense.id).seen[0]).toEqual(first);
    }));

  it("only takes reports from group members, about known events", () =>
    setup(async (t) => {
      const { ben, expense } = house(t);
      const eve = t.as("eve@example.com");
      expect(() => reportSeen(eve, expense.id, { event: "viewed" })).toThrow(
        ServiceError,
      );
      expect(() => viewExpense(eve, expense.id)).toThrow(ServiceError);
      expect(() =>
        reportSeen(ben, expense.id, { event: "read" as "viewed" }),
      ).toThrow(ServiceError);
      await pushesSettled();
    }));

  it("says per group member whether their notifications are on", () =>
    setup(async (t) => {
      const { ana, group } = house(t);
      await pushesSettled();
      expect(
        Object.fromEntries(
          getGroup(ana, group.id).members.map((m) => [m.name, m.notifications]),
        ),
      ).toEqual({ Ana: false, Ben: true, Cy: false, Dee: false, Pat: false });
    }));

  it("tells never asked from not now and blocked, until notifications go on", () =>
    setup(async (t) => {
      const { ana, ben, cy, dee, group, expense } = house(t);
      await pushesSettled();
      const status = () =>
        Object.fromEntries(
          getGroup(ana, group.id).members.map((m) => [
            m.name,
            m.notificationStatus,
          ]),
        );
      expect(status()).toMatchObject({
        Ben: { status: "on" },
        Cy: { status: "off" },
        Dee: { status: "off" },
        Pat: undefined,
      });

      reportNudge(dee, { event: "dismissed", offer: "install" });
      reportNudge(dee, { event: "dismissed", offer: "notify" });
      reportNudge(cy, { event: "blocked" });
      reportNudge(cy, { event: "dismissed", offer: "notify" });
      reportNudge(ben, { event: "dismissed", offer: "notify" });
      const after = status();
      expect(after).toMatchObject({
        Ben: { status: "on" },
        Cy: { status: "blocked", blockedAt: expect.stringMatching(/^\d{4}-/) },
        Dee: {
          status: "snoozed",
          offer: "notify",
          dismissedAt: expect.stringMatching(/^\d{4}-/),
        },
      });
      expect(
        viewExpense(ana, expense.id).seen.map((s) => s.notificationStatus),
      ).toEqual([after.Ben, after.Cy]);

      updateNotifyPrefs(cy, { expenses: true });
      expect(status().Cy).toEqual({ status: "on" });
      subscribe(dee, { endpoint: "https://push.example.com/dee", keys: key });
      expect(status().Dee).toEqual({ status: "on" });
      unsubscribe(dee, "https://push.example.com/dee");
      expect(status().Dee).toEqual({ status: "off" });

      expect(() =>
        reportNudge(dee, { event: "dismissed", offer: "nope" as "notify" }),
      ).toThrow(ServiceError);
    }));
});
