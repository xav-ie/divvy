import { groupMembers } from "../db/groups.ts";
import { todayLocal } from "../domain/recurring.ts";
import type { LocalDate, MemberId } from "../domain/types.ts";
import { listChores } from "./chores.ts";
import { requireGroup, type Ctx } from "./context.ts";
import { parse } from "./parse.ts";
import { id } from "./schemas.ts";

interface DisplayTurn {
  /** Null when everyone in the rotation is away. */
  memberId: MemberId | null;
  name: string | null;
  start: LocalDate;
  end: LocalDate;
}

export interface DisplayChores {
  group: string;
  today: LocalDate;
  chores: {
    name: string;
    current: DisplayTurn | null;
    next: DisplayTurn | null;
  }[];
}

/** A group's chores cut down for a small screen: who's up now and who's next. */
export function displayChores(
  ctx: Ctx,
  groupId: number,
  today = todayLocal(),
): DisplayChores {
  const group = requireGroup(ctx, parse(id, groupId));
  const names = new Map(
    groupMembers(ctx.db, group.id).map((m) => [m.id, m.name]),
  );
  const turn = (t: {
    memberId: MemberId | null;
    start: LocalDate;
    end: LocalDate;
  }) => ({
    memberId: t.memberId,
    name: t.memberId === null ? null : (names.get(t.memberId) ?? null),
    start: t.start,
    end: t.end,
  });
  return {
    group: group.name,
    today,
    chores: listChores(ctx, group.id, today).chores.map((c) => {
      const next = c.turns.find((t) => t.start > today);
      return {
        name: c.name,
        current: c.current && turn(c.current),
        next: next ? turn(next) : null,
      };
    }),
  };
}
