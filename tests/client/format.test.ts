import { describe, expect, it } from "vitest";
import { formatWhen } from "../../src/client/format.ts";

describe("formatWhen", () => {
  const now = new Date(2026, 11, 3, 21, 0);
  it("gives the time for today, the day before that, and the year once it differs", () => {
    expect(formatWhen(new Date(2026, 11, 3, 18, 31).toISOString(), now)).toBe(
      "6:31 PM",
    );
    expect(formatWhen(new Date(2026, 11, 2, 23, 59).toISOString(), now)).toBe(
      "Dec 2",
    );
    expect(formatWhen(new Date(2025, 11, 4, 9, 2).toISOString(), now)).toBe(
      "Dec 4, 2025",
    );
  });
});
