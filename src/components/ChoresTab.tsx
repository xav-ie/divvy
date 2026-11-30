import { useState, type ReactNode } from "react";
import { api } from "../client/api.ts";
import { day, todayLocal } from "../client/format.ts";
import { goWithToast } from "../client/toast.ts";
import Avatar from "./Avatar.tsx";
import { Icon } from "./icons.tsx";
import RichText, { PersonSpan } from "./RichText.tsx";
import {
  ConfirmButton,
  ErrorText,
  Field,
  useAction,
  useReveal,
} from "./ui.tsx";

interface Turn {
  start: string;
  end: string;
  memberId: number | null;
  swappedFrom: number | null;
}

export interface ChoreView {
  id: number;
  name: string;
  instructions: string;
  everyDays: number;
  starts: string;
  ends: string | null;
  rotation: number[];
  current: Turn | null;
  turns: Turn[];
  canEdit: boolean;
}

interface AwayView {
  id: number;
  memberId: number;
  from: string;
  until: string;
  canEdit: boolean;
}

interface Member {
  id: number;
  name: string;
  isYou: boolean;
  placeholder?: boolean;
}

const MINE_KEY = "divvy-chores-mine";

/** "Every week", "Every 2 weeks", "Every day", "Every 3 days". */
export const cadence = (days: number) =>
  days === 1
    ? "Every day"
    : days === 7
      ? "Every week"
      : days % 7 === 0
        ? `Every ${days / 7} weeks`
        : `Every ${days} days`;

const span = (t: Turn) =>
  t.start === t.end ? day(t.start) : `${day(t.start)} – ${day(t.end)}`;

/** A section that opens and closes, with a chevron that turns when open. */
const SUMMARY =
  "flex min-h-11 cursor-pointer items-center justify-between gap-2 px-3 font-medium";
const CHEVRON =
  "shrink-0 text-muted transition-transform group-open:rotate-180";

/**
 * Where a chore stands today: the turn under way (if one is), the next one
 * to start, and every turn not over yet. The roster and the cards share it.
 */
function standing(c: ChoreView, today: string) {
  const ahead = c.turns.filter((t) => t.end >= today);
  const now = ahead[0] && ahead[0].start <= today ? ahead[0] : null;
  const next = ahead.find((t) => !now || t.start > now.start);
  return { ahead, now, next };
}

/** Instructions as steps: one per line, bullets and dashes dropped. */
const steps = (text: string) =>
  text
    .split("\n")
    .map((l) => l.replace(/^\s*[-*•]\s*/, "").trim())
    .filter(Boolean);

/**
 * A group's chores: who's up now, the schedule (everyone's or just yours),
 * swapping turns, and time away. Changes reload the page.
 */
export default function ChoresTab({
  groupId,
  members,
  me,
  isCreator,
  initial,
}: {
  groupId: number;
  members: Member[];
  me: number;
  isCreator: boolean;
  initial: { chores: ChoreView[]; away: AwayView[] };
}) {
  const [mine, setMine] = useState(
    () => localStorage.getItem(MINE_KEY) === "1",
  );
  const nameOf = (id: number | null) => {
    const m = members.find((x) => x.id === id);
    return m ? (m.isYou ? "You" : m.name) : "Nobody (everyone's away)";
  };
  const people = members.map((m) => ({ id: m.id, name: m.name }));
  // Today on this device, not the server's (UTC) day.
  const today = todayLocal();
  const awayNow = new Set(
    initial.away
      .filter((a) => a.from <= today && today < a.until)
      .map((a) => a.memberId),
  );
  /** A sentence with everyone's name (and "you") in their color. */
  const say = (text: string) => (
    <RichText text={text} people={people} viewer={{ id: me }} />
  );
  const changed = (msg: string) =>
    goWithToast(location.pathname + location.search, msg);
  const pick = (on: boolean) => {
    setMine(on);
    localStorage.setItem(MINE_KEY, on ? "1" : "0");
  };

  return (
    <div className="space-y-4">
      <a
        href={`/groups/${groupId}/chores/new`}
        className="btn btn-primary w-full md:w-auto"
      >
        <Icon name="addItem" />
        Add chore
      </a>
      {initial.chores.length === 0 ? (
        <p className="card p-4 text-muted">
          No chores yet. Add one, like dishes or trash, and divvy takes turns
          for you: everyone in order, skipping whoever is away.
        </p>
      ) : (
        <>
          <div
            className="flex gap-2"
            role="radiogroup"
            aria-label="Whose turns to show"
          >
            <button
              type="button"
              role="radio"
              aria-checked={!mine}
              className="chip"
              onClick={() => pick(false)}
            >
              Everyone
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={mine}
              className="chip"
              onClick={() => pick(true)}
            >
              Just my turns
            </button>
          </div>
          {/* Everyone's, even under Just my turns: it answers who's on what.
              One chore's card already leads with it. */}
          {initial.chores.length > 1 && (
            <UpNow chores={initial.chores} members={members} today={today} />
          )}
          <ul className="space-y-3" aria-label="Chores">
            {initial.chores.map((c) => (
              <Chore
                key={c.id}
                c={c}
                me={me}
                today={today}
                awayNow={awayNow}
                mine={mine}
                isCreator={isCreator}
                members={members}
                nameOf={nameOf}
                say={say}
                groupId={groupId}
                onChanged={changed}
              />
            ))}
          </ul>
        </>
      )}
      {/* Time away only matters once there are turns to skip; any still
          recorded stay listed so they can be removed. */}
      {(initial.chores.length > 0 || initial.away.length > 0) && (
        <Away
          groupId={groupId}
          me={me}
          isCreator={isCreator}
          members={members}
          away={initial.away}
          nameOf={nameOf}
          say={say}
          onChanged={changed}
        />
      )}
    </div>
  );
}

/** "until Fri Dec 4" for a turn under way, "starts Mon Dec 7" before it. */
const when = (t: Turn, today: string) =>
  t.start <= today ? `until ${day(t.end)}` : `starts ${day(t.start)}`;

/** A member's avatar, or an empty circle when nobody holds the turn. */
function Face({
  member,
  size = "md",
}: {
  member: Member | undefined;
  size?: "sm" | "md";
}) {
  return member ? (
    <Avatar
      name={member.name}
      id={member.id}
      placeholder={member.placeholder}
      size={size}
    />
  ) : (
    <span
      aria-hidden="true"
      className={`avatar avatar-placeholder ${size === "sm" ? "h-8 w-8" : "h-9 w-9"}`}
    />
  );
}

/** "You" in the accent, anyone else in their hue, or nobody when all are away. */
function Holder({
  member,
  className = "",
}: {
  member: Member | undefined;
  className?: string;
}) {
  if (!member)
    return <span className={className}>Nobody (everyone's away)</span>;
  return member.isYou ? (
    <span className={`text-accent ${className}`}>You</span>
  ) : (
    <PersonSpan name={member.name} id={member.id} className={className} />
  );
}

/** Every chore with whoever holds its turn right now, one row each. */
function UpNow({
  chores,
  members,
  today,
}: {
  chores: ChoreView[];
  members: Member[];
  today: string;
}) {
  return (
    <section className="card overflow-hidden" aria-labelledby="up-now-h">
      <h2 id="up-now-h" className="px-4 pt-3 font-semibold">
        Up now
      </h2>
      <ul className="divide-y divide-line" aria-label="Up now">
        {chores.map((c) => {
          const { now, next } = standing(c, today);
          const turn = now ?? next;
          const member = members.find((m) => m.id === turn?.memberId);
          const time = turn ? when(turn, today) : "no more turns";
          return (
            <li key={c.id}>
              <a
                href={`#chore-${c.id}`}
                className="row-link min-h-12 py-2"
                aria-label={`${c.name}: ${member ? (member.isYou ? "you" : member.name) : "nobody"}, ${time}`}
              >
                <Face member={member} />
                <span className="min-w-0 flex-1">
                  <span className="block break-words">
                    {turn ? (
                      <Holder member={member} className="font-semibold" />
                    ) : (
                      <span className="text-muted">Nobody</span>
                    )}
                  </span>
                  <span className="block break-words text-sm text-muted">
                    {c.name}
                    <span className="sm:hidden"> · {time}</span>
                  </span>
                </span>
                <span className="hidden shrink-0 text-sm text-muted sm:block">
                  {time}
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * The rotation in order as small avatars: whoever holds the turn ringed and
 * labeled "now", the next one "next", anyone away dimmed.
 */
function Rotation({
  c,
  members,
  now,
  next,
  awayNow,
}: {
  c: ChoreView;
  members: Member[];
  now: Turn | null;
  next: Turn | undefined;
  awayNow: Set<number>;
}) {
  const order = c.rotation
    .map((id) => members.find((m) => m.id === id))
    .filter((m): m is Member => m !== undefined);
  // A swap can hand the turn to someone outside the order shown.
  if (now?.memberId != null && !order.some((m) => m.id === now.memberId)) {
    const m = members.find((x) => x.id === now.memberId);
    if (m) order.unshift(m);
  }
  if (order.length < 2) return null;
  return (
    <ol
      className="flex flex-wrap gap-x-2 gap-y-1"
      aria-label={`${c.name} order`}
    >
      {order.map((m) => {
        const isNow = now?.memberId === m.id;
        const isNext = !isNow && next?.memberId === m.id;
        const away = awayNow.has(m.id);
        const tag = isNow ? "now" : isNext ? "next" : away ? "away" : "";
        const says = [
          m.isYou ? "You" : m.name,
          isNow && "now",
          isNext && "next",
          away && "away",
        ]
          .filter(Boolean)
          .join(", ");
        return (
          <li
            key={m.id}
            className="flex w-11 flex-col items-center gap-0.5"
            title={says}
          >
            <span
              className={`rounded-full ${isNow ? "ring-2 ring-accent ring-offset-2 ring-offset-surface" : ""} ${away ? "opacity-40" : ""}`}
            >
              <Avatar
                name={m.name}
                id={m.id}
                placeholder={m.placeholder}
                size="sm"
              />
            </span>
            <span
              aria-hidden="true"
              className={`min-h-4 text-xs leading-4 ${isNow ? "font-semibold text-accent" : "text-muted"}`}
            >
              {tag}
            </span>
            <span className="sr-only">{says}</span>
          </li>
        );
      })}
    </ol>
  );
}

function Chore({
  c,
  me,
  today,
  awayNow,
  mine,
  isCreator,
  members,
  nameOf,
  say,
  groupId,
  onChanged,
}: {
  c: ChoreView;
  me: number;
  today: string;
  awayNow: Set<number>;
  mine: boolean;
  isCreator: boolean;
  members: Member[];
  nameOf: (id: number | null) => string;
  say: (text: string) => ReactNode;
  groupId: number;
  onChanged: (msg: string) => void;
}) {
  const [swapping, setSwapping] = useState<string | null>(null);
  const { ahead, now, next } = standing(c, today);
  const shown = ahead.filter((t) => !mine || t.memberId === me);
  const howTo = steps(c.instructions);
  const yours = ahead.find((t) => t.memberId === me);
  // Whoever holds the turn now, or goes first when none has started yet.
  const lead = now ?? next;
  const holder = members.find((m) => m.id === lead?.memberId);

  return (
    <li
      id={`chore-${c.id}`}
      className="card scroll-mt-4 space-y-3 p-4"
      aria-label={c.name}
    >
      <div className="space-y-3">
        <p className="flex items-baseline justify-between gap-2">
          <span className="min-w-0 break-words text-lg font-semibold">
            {c.name}
          </span>
          <span className="shrink-0 text-sm text-muted">
            {cadence(c.everyDays)}
          </span>
        </p>
        {lead ? (
          <p className="flex items-center gap-3">
            <Face member={holder} />
            <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2">
              <span className="break-words text-lg font-semibold">
                {holder?.isYou ? (
                  <span className="text-accent">Your turn</span>
                ) : holder ? (
                  <>
                    <PersonSpan
                      name={holder.name}
                      id={holder.id}
                      className="font-semibold"
                    />
                    's turn
                  </>
                ) : (
                  "Nobody's turn (everyone's away)"
                )}
              </span>
              <span className="text-sm text-muted">{when(lead, today)}</span>
            </span>
          </p>
        ) : (
          <p className="text-muted">No more turns: the last one is over.</p>
        )}
        <Rotation
          c={c}
          members={members}
          now={now}
          next={next}
          awayNow={awayNow}
        />
        <p className="text-sm text-muted">
          {say(
            [
              next && now
                ? `Next: ${nameOf(next.memberId)}, ${day(next.start)}`
                : "",
              yours && yours !== lead
                ? `Your next turn: ${day(yours.start)}`
                : "",
            ]
              .filter(Boolean)
              .join(" · "),
          )}
        </p>
      </div>

      {howTo.length > 0 && (
        <details className="group rounded-xl border border-line" open>
          <summary className={SUMMARY}>
            What to do
            <Icon name="expand" className={CHEVRON} />
          </summary>
          <ul className="list-disc space-y-1 px-3 pb-3 pl-8">
            {howTo.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </details>
      )}

      <details className="group rounded-xl border border-line">
        <summary className={SUMMARY}>
          {mine ? "Your turns" : "Schedule"} ({shown.length})
          <Icon name="expand" className={CHEVRON} />
        </summary>
        {shown.length === 0 ? (
          <p className="px-3 pb-3 text-muted">
            {mine ? "You have no turns in the next year." : "No turns ahead."}
          </p>
        ) : (
          <ul
            className="divide-y divide-line"
            aria-label={`${c.name} schedule`}
          >
            {shown.map((t) => (
              <TurnRow
                key={t.start}
                c={c}
                t={t}
                now={now}
                me={me}
                isCreator={isCreator}
                members={members}
                nameOf={nameOf}
                say={say}
                open={swapping === t.start}
                onOpen={(on) => setSwapping(on ? t.start : null)}
                onChanged={onChanged}
              />
            ))}
          </ul>
        )}
      </details>

      {c.canEdit && (
        <div className="flex flex-wrap gap-2">
          <a
            href={`/groups/${groupId}/chores/${c.id}`}
            className="btn btn-secondary px-3 text-sm"
          >
            <Icon name="edit" />
            Edit
          </a>
          <ConfirmButton
            compact
            className="ml-auto"
            label="Delete"
            question={`Delete the chore "${c.name}" and its schedule?`}
            onConfirm={async () => {
              await api("DELETE", `/api/chores/${c.id}`);
              onChanged(`Deleted ${c.name}`);
            }}
          />
        </div>
      )}
    </li>
  );
}

function TurnRow({
  c,
  t,
  now,
  me,
  isCreator,
  members,
  nameOf,
  say,
  open,
  onOpen,
  onChanged,
}: {
  c: ChoreView;
  t: Turn;
  now: Turn | null;
  me: number;
  isCreator: boolean;
  members: Member[];
  nameOf: (id: number | null) => string;
  say: (text: string) => ReactNode;
  open: boolean;
  onOpen: (on: boolean) => void;
  onChanged: (msg: string) => void;
}) {
  const { busy, error, run } = useAction();
  const reveal = useReveal<HTMLDivElement>(open);
  const isNow = now?.start === t.start;
  const canSwap = t.memberId !== null && (t.memberId === me || isCreator);
  const idx = c.turns.indexOf(t);
  // Who could take it: anyone else with a later turn to give back.
  const options = members
    .filter((m) => m.id !== t.memberId)
    .map((m) => ({
      m,
      later: c.turns.slice(idx + 1).find((x) => x.memberId === m.id),
    }))
    .filter((o) => o.later);
  const whose = t.memberId === me ? "your" : `${nameOf(t.memberId)}'s`;

  return (
    <li
      className={`px-3 py-2 ${isNow ? "bg-accent-soft" : ""}`}
      aria-label={`${span(t)}: ${nameOf(t.memberId)}`}
    >
      <div className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1">
        <span className="min-w-0 flex-1">
          <span className="block text-sm text-muted">
            {span(t)}
            {isNow ? " · now" : ""}
          </span>
          <span className="block font-medium">
            {say(nameOf(t.memberId))}
            {t.swappedFrom !== null && (
              <span className="font-normal text-muted">
                {" "}
                {say(
                  `(swapped with ${t.swappedFrom === me ? "you" : nameOf(t.swappedFrom)})`,
                )}
              </span>
            )}
          </span>
        </span>
        {canSwap && options.length > 0 && !open && (
          <button
            type="button"
            className="btn btn-secondary px-3 text-sm"
            aria-label={`Swap ${whose} turn ${span(t)}`}
            onClick={() => onOpen(true)}
          >
            Swap
          </button>
        )}
      </div>
      {open && (
        <div
          ref={reveal}
          className="mt-2 space-y-2 rounded-xl border border-accent p-3"
          role="group"
          aria-label={`Swap ${whose} turn`}
        >
          <p className="text-sm">
            {say(
              `Who takes ${whose} turn? They get it, and ${t.memberId === me ? "you take" : `${nameOf(t.memberId)} takes`} their next turn after it.`,
            )}
          </p>
          <ul className="space-y-2">
            {options.map(({ m, later }) => (
              <li key={m.id}>
                <button
                  type="button"
                  className="btn btn-secondary w-full justify-start gap-2 text-left"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await api("POST", `/api/chores/${c.id}/swap`, {
                        turnStart: t.start,
                        memberId: m.id,
                      });
                      onChanged(
                        `Swapped: ${m.isYou ? "you take" : `${m.name} takes`} ${day(t.start)}`,
                      );
                    })
                  }
                >
                  <Avatar
                    name={m.name}
                    id={m.id}
                    placeholder={m.placeholder}
                    size="sm"
                  />
                  <span className="min-w-0 flex-1">
                    {say(m.isYou ? "You" : m.name)}
                    <span className="block text-sm font-normal text-muted">
                      gives back {day(later!.start)}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            className="btn btn-secondary w-full"
            disabled={busy}
            onClick={() => onOpen(false)}
          >
            Cancel
          </button>
          <ErrorText>{error}</ErrorText>
        </div>
      )}
    </li>
  );
}

function Away({
  groupId,
  me,
  isCreator,
  members,
  away,
  nameOf,
  say,
  onChanged,
}: {
  groupId: number;
  me: number;
  isCreator: boolean;
  members: Member[];
  away: AwayView[];
  nameOf: (id: number | null) => string;
  say: (text: string) => ReactNode;
  onChanged: (msg: string) => void;
}) {
  const today = todayLocal();
  const [adding, setAdding] = useState(false);
  const [who, setWho] = useState(me);
  const [from, setFrom] = useState(today);
  const [until, setUntil] = useState("");
  const [tried, setTried] = useState(false);
  const { busy, error, run } = useAction();
  const reveal = useReveal<HTMLDivElement>(adding);
  const untilError =
    tried && !(until > from)
      ? "Pick the day they're back, after they leave"
      : "";
  // Only the group's creator can mark someone else away.
  const choices = isCreator ? members : members.filter((m) => m.id === me);

  return (
    <section className="card space-y-3 p-4" aria-labelledby="away-h">
      <h2 id="away-h" className="font-semibold">
        Time away
      </h2>
      <p className="text-sm text-muted">
        Turns that start while someone is away go to the next person instead.
      </p>
      {away.length > 0 && (
        <ul className="divide-y divide-line" aria-label="Time away">
          {away.map((a) => (
            <li
              key={a.id}
              className="flex min-h-11 flex-wrap items-center gap-2 py-2"
            >
              <span className="min-w-0 flex-1">
                <span className="block font-medium">
                  {say(a.memberId === me ? "You" : nameOf(a.memberId))}
                </span>
                <span className="block text-sm text-muted">
                  {a.from <= today ? "Away now" : `Away from ${day(a.from)}`},
                  back {day(a.until)}
                </span>
              </span>
              {a.canEdit && (
                <ConfirmButton
                  compact
                  label="Remove"
                  name={`Remove ${nameOf(a.memberId)}'s time away`}
                  question={`Remove ${a.memberId === me ? "your" : `${nameOf(a.memberId)}'s`} time away? Their turns come back.`}
                  onConfirm={async () => {
                    await api("DELETE", `/api/away/${a.id}`);
                    onChanged("Time away removed");
                  }}
                />
              )}
            </li>
          ))}
        </ul>
      )}
      {!adding ? (
        <button
          type="button"
          className="btn btn-secondary w-full"
          onClick={() => setAdding(true)}
        >
          Add time away
        </button>
      ) : (
        <div
          ref={reveal}
          className="space-y-3"
          role="group"
          aria-label="Add time away"
        >
          {choices.length > 1 && (
            <div>
              <p className="label">Who's away</p>
              <div
                className="flex flex-wrap gap-2"
                role="radiogroup"
                aria-label="Who's away"
              >
                {choices.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    role="radio"
                    aria-checked={who === m.id}
                    className="chip"
                    title={m.isYou ? "You" : m.name}
                    onClick={() => setWho(m.id)}
                  >
                    <Avatar
                      name={m.name}
                      id={m.id}
                      placeholder={m.placeholder}
                      size="sm"
                    />
                    <span className="truncate">
                      {say(m.isYou ? "You" : m.name)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="grid grid-cols-2 items-start gap-2">
            <Field
              label="Away from"
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
            <Field
              label="Back on"
              type="date"
              value={until}
              min={from}
              error={untilError}
              onChange={(e) => setUntil(e.target.value)}
            />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              className="btn btn-secondary flex-1"
              disabled={busy}
              onClick={() => setAdding(false)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary flex-1"
              disabled={busy}
              onClick={() => {
                setTried(true);
                if (!(until > from)) return;
                void run(async () => {
                  await api("POST", `/api/groups/${groupId}/away`, {
                    memberId: who,
                    from,
                    until,
                  });
                  onChanged(
                    `${who === me ? "You're" : `${nameOf(who)} is`} away until ${day(until)}`,
                  );
                });
              }}
            >
              {busy ? "Saving…" : "Save time away"}
            </button>
          </div>
          <ErrorText>{error}</ErrorText>
        </div>
      )}
    </section>
  );
}
