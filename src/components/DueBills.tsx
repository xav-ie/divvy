import { api } from "../client/api.ts";
import { goWithToast } from "../client/toast.ts";
import { formatCents } from "../domain/money.ts";
import { addDueHref, monthName } from "../domain/recurring.ts";
import { Icon } from "./icons.tsx";
import { ErrorText, useAction } from "./ui.tsx";

export interface DueRow {
  recurringId: number;
  groupId: number;
  title: string;
  amountCents: number;
  month: string;
  /** "🏠 House", shown where bills from several groups mix (Home). */
  groupName?: string;
}

/**
 * The "Due" section: each repeating bill month waiting for a person, with
 * "Add it" (the expense form, prefilled) and "Skip this month". Renders
 * nothing when nothing is due.
 */
export default function DueBills({ bills }: { bills: DueRow[] }) {
  if (bills.length === 0) return null;
  return (
    <section aria-labelledby="due-h" className="mb-6">
      <h2
        id="due-h"
        className="mb-2 text-sm font-semibold tracking-wide text-muted uppercase"
      >
        Due
      </h2>
      <ul className="card divide-y divide-line overflow-hidden">
        {bills.map((b) => (
          <Row key={`${b.recurringId}-${b.month}`} b={b} />
        ))}
      </ul>
    </section>
  );
}

function Row({ b }: { b: DueRow }) {
  const skip = useAction();
  const month = monthName(b.month);
  return (
    <li className="space-y-3 p-4" aria-label={`${b.title} for ${month}`}>
      <div>
        <p className="font-medium break-words">
          {b.title} is due · {formatCents(b.amountCents)}
        </p>
        <p className="text-sm text-muted">
          {[month, b.groupName].filter(Boolean).join(" · ")}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <a
          href={addDueHref(b)}
          className="btn btn-primary flex-1 whitespace-nowrap"
        >
          <Icon name="addExpense" />
          Add it
        </a>
        <button
          type="button"
          className="btn btn-secondary flex-1 whitespace-nowrap"
          disabled={skip.busy}
          onClick={() =>
            skip.run(async () => {
              await api("POST", `/api/recurring/${b.recurringId}/skip`, {
                month: b.month,
              });
              goWithToast(
                location.pathname + location.search,
                `Skipped ${b.title} for ${month}`,
              );
            })
          }
        >
          <Icon name="skip" />
          {skip.busy ? "Skipping…" : "Skip this month"}
        </button>
      </div>
      <ErrorText>{skip.error}</ErrorText>
    </li>
  );
}
