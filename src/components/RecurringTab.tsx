import { api } from "../client/api.ts";
import { formatDate } from "../client/format.ts";
import { goWithToast } from "../client/toast.ts";
import { formatCents } from "../domain/money.ts";
import { monthName } from "../domain/recurring.ts";
import { Icon } from "./icons.tsx";
import RichText from "./RichText.tsx";
import { ConfirmButton, ErrorText, useAction } from "./ui.tsx";

export interface RecurringView {
  id: number;
  title: string;
  dayOfMonth: number;
  /** The usual amount, updated each time it's added. */
  amountCents: number;
  split: Record<number, number>;
  payerMemberId: number;
  status: "due" | "upcoming";
  /** `YYYY-MM` months due now, oldest first (shown in the Due section). */
  due: string[];
  /** The next date it comes due. */
  nextDue: string;
  paused: boolean;
  canEdit: boolean;
}

interface Member {
  id: number;
  name: string;
}

const ordinal = (n: number) =>
  `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`;

/**
 * A group's repeating bills, the list on the group page's Repeating tab.
 * Each is a template a person adds (or skips) every month; none ever posts
 * an expense by itself. Changes reload the page so the list stays in step.
 */
export default function RecurringBills({
  groupId,
  members,
  initial,
}: {
  groupId: number;
  members: Member[];
  /** Rendered by the server, so the list shows at once. */
  initial: RecurringView[];
}) {
  const nameOf = (id: number) =>
    members.find((m) => m.id === id)?.name ?? "A former member";
  const changed = (msg: string) =>
    goWithToast(location.pathname + location.search, msg);

  return (
    <div className="space-y-3">
      <a
        href={`/groups/${groupId}/recurring/new`}
        className="btn btn-primary w-full md:w-auto"
      >
        <Icon name="recurring" />
        Add repeating bill
      </a>
      {initial.length === 0 ? (
        <p className="card p-4 text-muted">
          For bills that come every month, like rent, internet or electric.
          divvy shows each one as due on its day, and you add it (changing the
          amount if it varies) or skip it.
        </p>
      ) : (
        <ul className="space-y-3" aria-label="Repeating bills">
          {initial.map((r) => (
            <Row
              key={r.id}
              groupId={groupId}
              r={r}
              nameOf={nameOf}
              people={members}
              onChanged={changed}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function Row({
  groupId,
  r,
  nameOf,
  people,
  onChanged,
}: {
  groupId: number;
  r: RecurringView;
  nameOf: (id: number) => string;
  /** The group, the viewer named "You", so names render in their hues. */
  people: Member[];
  onChanged: (message: string) => void;
}) {
  const pause = useAction();
  const who = Object.entries(r.split)
    .filter(([, w]) => w > 0)
    .map(([id]) => nameOf(Number(id)));
  const status = r.paused
    ? "Paused: it won't come due until you resume it"
    : r.due.length
      ? `Due for ${r.due.map(monthName).join(", ")}`
      : `Next due ${formatDate(r.nextDue)}`;

  return (
    <li className="card space-y-3 p-4" aria-label={r.title}>
      <div>
        <p className="flex items-center gap-2 text-title-md">
          <Icon name="recurring" className="text-muted" />
          <span className="min-w-0 flex-1 break-words">{r.title}</span>
          <span className="shrink-0">{formatCents(r.amountCents)}</span>
        </p>
        <p className="text-sm text-muted">
          <RichText
            text={`Monthly on the ${ordinal(r.dayOfMonth)} · ${nameOf(r.payerMemberId)} ${
              nameOf(r.payerMemberId) === "You" ? "pay" : "pays"
            } · split with ${who.map((n) => (n === "You" ? "you" : n)).join(", ")}`}
            people={people}
            viewer={{ id: people.find((m) => m.name === "You")?.id }}
          />
        </p>
        <p
          className={`mt-1 text-sm font-medium ${r.due.length && !r.paused ? "text-accent" : ""}`}
        >
          {status}
        </p>
      </div>

      {r.canEdit && (
        <div className="flex flex-wrap gap-2">
          <a
            href={`/groups/${groupId}/recurring/${r.id}`}
            className="btn btn-secondary px-3 text-sm"
          >
            <Icon name="edit" />
            Edit
          </a>
          <button
            type="button"
            className="btn btn-secondary px-3 text-sm"
            disabled={pause.busy}
            onClick={() =>
              pause.run(async () => {
                await api("PATCH", `/api/recurring/${r.id}`, {
                  paused: !r.paused,
                });
                onChanged(
                  r.paused ? `Resumed ${r.title}` : `Paused ${r.title}`,
                );
              })
            }
          >
            <Icon name={r.paused ? "resume" : "pause"} />
            {r.paused ? "Resume" : "Pause"}
          </button>
          <ConfirmButton
            compact
            className="ml-auto"
            label="Delete"
            question={`Delete the repeating bill "${r.title}"? Expenses already added from it stay.`}
            onConfirm={async () => {
              await api("DELETE", `/api/recurring/${r.id}`);
              onChanged(`Deleted ${r.title}`);
            }}
          />
        </div>
      )}
      <ErrorText>{pause.error}</ErrorText>
    </li>
  );
}
