import { describe, expect, it } from "vitest";
import {
  emptyState,
  splitInvalid,
  type EditorState,
} from "../../src/components/editor/model.ts";

const start = (patch: Partial<EditorState> = {}): EditorState => ({
  ...emptyState([1, 2], 1, "2026-11-01"),
  title: "Rent",
  amount: "30",
  ...patch,
});

describe("which splits the editor marks invalid", () => {
  it("leaves a split that adds up alone", () => {
    const s = start();
    expect(splitInvalid(s, s.single)).toBe(false);
  });

  it("marks a split with nobody in it", () => {
    const s = start();
    expect(splitInvalid(s, { ...s.single, who: [] })).toBe(true);
  });

  it("marks percentages that don't add up to 100", () => {
    const s = start();
    const item = {
      ...s.single,
      splitType: "percent" as const,
      values: { 1: "40", 2: "40" },
    };
    expect(splitInvalid(s, item)).toBe(true);
    expect(splitInvalid(s, { ...item, values: { 1: "40", 2: "60" } })).toBe(
      false,
    );
  });

  it("leaves an empty amount to the amount field", () => {
    const s = start({ amount: "" });
    expect(splitInvalid(s, s.single)).toBe(false);
  });
});
