import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  draftKey,
  readDraft,
  sameValues,
  store,
  stored,
} from "../../src/client/draft.ts";
import {
  EditorDraft,
  fromDraft,
  toDraft,
} from "../../src/components/editor/draft.ts";
import { emptyState, newItem } from "../../src/components/editor/model.ts";

const Draft = z.object({
  title: z.string(),
  split: z.enum(["equal", "percent"]),
  paid: z.object({ amount: z.string() }),
});

/** sessionStorage as the browser has it, for the worker these tests run in. */
function fakeStorage(): Map<string, string> {
  const items = new Map<string, string>();
  vi.stubGlobal("sessionStorage", {
    getItem: (k: string) => items.get(k) ?? null,
    setItem: (k: string, v: string) => void items.set(k, v),
    removeItem: (k: string) => void items.delete(k),
  });
  return items;
}

afterEach(() => vi.unstubAllGlobals());

describe("form drafts", () => {
  it("keys a draft by its form and target", () => {
    expect(draftKey("expense-edit", 12)).toBe("divvy-draft:expense-edit:12");
    expect(draftKey("expense-repeating", "3:2026-11")).not.toBe(
      draftKey("expense-new", 3),
    );
  });

  it("reads a stored draft back", () => {
    const draft = { title: "Rent", split: "equal", paid: { amount: "30" } };
    expect(readDraft(Draft, JSON.stringify(draft))).toEqual(draft);
  });

  it("ignores no draft, text that isn't JSON and a stale shape", () => {
    expect(readDraft(Draft, null)).toBeNull();
    expect(readDraft(Draft, "{not json")).toBeNull();
    expect(readDraft(Draft, JSON.stringify({ title: "Rent" }))).toBeNull();
    expect(
      readDraft(
        Draft,
        JSON.stringify({ title: "Rent", split: "half", paid: { amount: "" } }),
      ),
    ).toBeNull();
    expect(readDraft(Draft, "null")).toBeNull();
  });

  it("compares values in any key order, nested too", () => {
    expect(
      sameValues(
        { title: "a", paid: { amount: "x", note: "" } },
        { paid: { note: "", amount: "x" }, title: "a" },
      ),
    ).toBe(true);
    expect(sameValues({ title: "a" }, { title: "b" })).toBe(false);
    expect(sameValues({ from: undefined, title: "a" }, { title: "a" })).toBe(
      true,
    );
  });

  it("writes, reads back and drops a draft", () => {
    const items = fakeStorage();
    const key = draftKey("settle", "1:::");
    store(key, '{"amount":"5"}');
    expect(stored(key)).toBe('{"amount":"5"}');
    store(key, null);
    expect(stored(key)).toBeNull();
    expect(items.size).toBe(0);
  });

  it("keeps nothing, quietly, when storage is off", () => {
    vi.stubGlobal("sessionStorage", {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("full");
      },
      removeItem: () => {
        throw new Error("denied");
      },
    });
    expect(() => store("k", "v")).not.toThrow();
    expect(stored("k")).toBeNull();
  });
});

describe("the expense form's draft", () => {
  it("round trips through JSON and the schema, with fresh item keys", () => {
    const s = {
      ...emptyState([1, 2], 1, "2026-11-01"),
      title: "Dinner",
      itemize: true,
      items: [
        newItem([1, 2], { name: "Pizza", price: "20" }),
        newItem([2], {
          name: "Wine",
          price: "12",
          splitType: "exact" as const,
          values: { 2: "12.00" },
        }),
      ],
      paid: { 1: "32.00" },
    };
    const back = readDraft(EditorDraft, JSON.stringify(toDraft(s)));
    expect(back).not.toBeNull();
    const restored = fromDraft(back!);
    expect(sameValues(toDraft(restored), toDraft(s))).toBe(true);
    // Keys are only for rendering: new ones, never reused from the stored draft.
    expect(restored.items.map((it) => it.key)).not.toEqual(
      s.items.map((it) => it.key),
    );
    expect(JSON.stringify(toDraft(s))).not.toContain('"key"');
  });

  it("ignores a draft from an older form", () => {
    const old = { ...toDraft(emptyState([1], 1, "2026-11-01")), items: [] };
    expect(readDraft(EditorDraft, JSON.stringify(old))).toBeNull();
  });
});
