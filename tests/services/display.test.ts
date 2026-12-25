import { describe, expect, it } from "vitest";
import { createChore } from "../../src/services/chores.ts";
import { displayChores } from "../../src/services/display.ts";
import { createGroup, updateGroup } from "../../src/services/groups.ts";
import { addMember } from "../../src/services/members.ts";
import { setup } from "../helpers.ts";

describe("display chores", () => {
  it("names who's up now and next", () =>
    setup(({ as }) => {
      const ana = as("ana@example.com");
      const ben = as("ben@example.com");
      const group = createGroup(ana, { name: "House" });
      addMember(ana, group.id, { email: "ben@example.com" });
      updateGroup(ana, group.id, { chores: true });
      const a = ana.user.memberId;
      const b = ben.user.memberId;
      createChore(
        ana,
        group.id,
        {
          name: "Dishes",
          everyDays: 7,
          starts: "2026-11-16",
          rotation: [a, b],
        },
        "2026-11-19",
      );
      expect(displayChores(ben, group.id, "2026-11-19")).toEqual({
        group: "House",
        today: "2026-11-19",
        chores: [
          {
            name: "Dishes",
            current: {
              memberId: a,
              name: "Ana",
              start: "2026-11-16",
              end: "2026-11-22",
            },
            next: {
              memberId: b,
              name: "Ben",
              start: "2026-11-23",
              end: "2026-11-29",
            },
          },
        ],
      });
    }));
});
