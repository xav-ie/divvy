import { describe, expect, it } from "vitest";
import { backTrail, browsedFrom } from "../../src/domain/back.ts";

const groups = { href: "/groups", label: "Groups" };
const maple = { href: "/groups/1", label: "🏠 Maple St" };
/** The expense detail's fixed trail. */
const fixed = [groups, maple];

describe("backTrail", () => {
  it("keeps the fixed trail on a cold load", () => {
    expect(backTrail(fixed, "/expenses/7", undefined, {})).toEqual({
      crumbs: fixed,
      history: false,
    });
  });

  it("follows the page you came from, after that page's own trail", () => {
    const visits = {
      "/people/2": { label: "Ben", crumbs: [{ href: "/", label: "Home" }] },
    };
    expect(backTrail(fixed, "/expenses/7", "/people/2", visits)).toEqual({
      crumbs: [
        { href: "/", label: "Home" },
        { href: "/people/2", label: "Ben" },
      ],
      history: true,
    });
  });

  it("keeps the query of the page you came from", () => {
    const visits = {
      "/groups/1?tab=balances": { label: "🏠 Maple St", crumbs: [groups] },
    };
    expect(
      backTrail(
        [{ href: "/", label: "Home" }],
        "/people/2",
        "/groups/1?tab=balances",
        visits,
      ),
    ).toEqual({
      crumbs: [
        groups,
        { href: "/groups/1?tab=balances", label: "🏠 Maple St" },
      ],
      history: true,
    });
  });

  it("goes back in history to the fixed parent even without its name", () => {
    expect(backTrail(fixed, "/expenses/7", "/groups/1", {})).toEqual({
      crumbs: fixed,
      history: true,
    });
  });

  it("keeps the fixed trail for an unremembered page that isn't the parent", () => {
    expect(backTrail(fixed, "/expenses/7", "/people/2", {})).toEqual({
      crumbs: fixed,
      history: false,
    });
  });

  it("skips a form you passed through for the fixed trail", () => {
    for (const from of [
      "/expenses/7/edit",
      "/expenses/new",
      "/groups/1/expenses/new",
      "/settle?groupId=1",
      "/groups/1/recurring/new",
      "/who",
    ])
      expect(
        backTrail(fixed, "/expenses/7", from, {
          [from]: { label: "Form", crumbs: [] },
        }),
      ).toEqual({ crumbs: fixed, history: false });
  });

  it("ends a trail that passes through this page just before it", () => {
    const visits = {
      "/people/2": {
        label: "Ben",
        crumbs: [groups, maple, { href: "/expenses/7", label: "Electric" }],
      },
    };
    expect(backTrail(fixed, "/expenses/7", "/people/2", visits)).toEqual({
      crumbs: [groups, maple],
      history: false,
    });
  });

  it("keeps a page's trail when only its query changes, like a tab", () => {
    const visits = {
      "/groups/1": {
        label: "🏠 Maple St",
        crumbs: [{ href: "/", label: "Home" }],
      },
    };
    expect(
      backTrail([groups], "/groups/1?tab=balances", "/groups/1", visits),
    ).toEqual({ crumbs: [{ href: "/", label: "Home" }], history: false });
  });

  it("falls back to the fixed trail when the loop leaves nothing", () => {
    const visits = { "/groups/1": { label: "🏠 Maple St", crumbs: [] } };
    expect(
      backTrail([groups], "/groups/1?tab=balances", "/groups/1", visits),
    ).toEqual({ crumbs: [groups], history: false });
  });

  it("gives a tab page no trail wherever you came from", () => {
    const visits = { "/people/2": { label: "Ben", crumbs: [] } };
    expect(backTrail([], "/groups", "/people/2", visits)).toEqual({
      crumbs: [],
      history: false,
    });
  });
});

describe("browsedFrom", () => {
  it("is the tabs, groups, people, expenses and payments you browse", () => {
    for (const p of [
      "/",
      "/groups",
      "/groups/",
      "/activity",
      "/activity?deleted=1",
      "/profile",
      "/payments/4",
      "/groups/1",
      "/groups/1?tab=balances",
      "/people/2",
      "/people/2?groupId=1",
      "/expenses/7",
    ])
      expect(browsedFrom(p), p).toBe(true);
  });

  it("isn't a form, a redirect or a one off page", () => {
    for (const p of [
      "/expenses/new",
      "/expenses/7/edit",
      "/groups/1/expenses/new",
      "/groups/1/members",
      "/groups/1/recurring/3",
      "/settle",
      "/link/abc",
      "/who",
    ])
      expect(browsedFrom(p), p).toBe(false);
  });
});
