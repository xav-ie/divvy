import { useEffect, useState } from "react";
import { z } from "zod";
import { api, errorMessage } from "../client/api.ts";
import { RecurringBill } from "../client/responses.ts";
import { draftKey, useDraft } from "../client/draft.ts";
import { centsInput } from "../client/format.ts";
import { goWithToast } from "../client/toast.ts";
import { parseCents } from "../domain/money.ts";
import Avatar from "./Avatar.tsx";
import { PersonSpan } from "./RichText.tsx";
import {
  ErrorText,
  Field,
  focusFirstInvalid,
  SelectField,
  Skeleton,
  useAction,
  useLeaveGuard,
} from "./ui.tsx";

interface Member {
  id: number;
  name: string;
  isYou: boolean;
  placeholder?: boolean;
}

interface Props {
  groupId: number;
  members: Member[];
  me: number;
  /** Present when editing; the template is loaded from the group's list. */
  recurringId?: number;
}

interface FormState {
  title: string;
  day: number;
  amount: string;
  payer: number;
  split: Record<number, number>;
}

const label = (m: Member) => (m.isYou ? "You" : m.name);

const SPLIT_ERROR_ID = "recurring-split-error";

const RecurringDraft = z.object({
  title: z.string(),
  day: z.number(),
  amount: z.string(),
  payer: z.number(),
  split: z.record(z.string(), z.number()),
});

/** Create or edit a repeating bill: a monthly template someone adds (or skips) each time it comes due. */
export default function RecurringForm(props: Props) {
  const { groupId, members, me, recurringId } = props;
  const [loaded, setLoaded] = useState<FormState | null>(
    recurringId
      ? null
      : {
          title: "",
          day: 1,
          amount: "",
          payer: me,
          split: Object.fromEntries(members.map((m) => [m.id, 1])),
        },
  );
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    if (!recurringId) return;
    api(
      "GET",
      `/api/groups/${groupId}/recurring`,
      undefined,
      z.array(RecurringBill),
    )
      .then((list) => {
        const r = list.find((x) => x.id === recurringId);
        if (!r)
          return setLoadError("That repeating bill doesn't exist anymore");
        setLoaded({
          title: r.title,
          day: r.dayOfMonth,
          amount: centsInput(r.amountCents),
          payer: r.payerMemberId,
          split: r.split,
        });
      })
      .catch((err) => setLoadError(errorMessage(err)));
  }, [groupId, recurringId]);

  if (loadError) return <ErrorText>{loadError}</ErrorText>;
  if (!loaded) return <Skeleton rows={4} />;
  return <RecurringFields {...props} initial={loaded} />;
}

/** The form itself, from the bill as it is (or a blank one): its draft starts from that. */
function RecurringFields({
  groupId,
  members,
  recurringId,
  initial,
}: Props & { initial: FormState }) {
  const [f, setF] = useState(initial);
  const draft = useDraft(
    recurringId
      ? draftKey("recurring-edit", recurringId)
      : draftKey("recurring-new", groupId),
    RecurringDraft,
    f,
    initial,
    setF,
  );
  const guard = useLeaveGuard(draft.dirty, draft.drop);
  const [tried, setTried] = useState(false);
  const { busy, error, run } = useAction();

  const set = (p: Partial<FormState>) => setF({ ...f, ...p });
  const cents = parseCents(f.amount);
  const titleError = tried && !f.title.trim() ? "Give the bill a title" : "";
  const amountError =
    tried && !(cents && cents > 0) ? "Enter an amount above $0.00" : "";
  const splitError =
    tried && !Object.values(f.split).some((w) => w > 0)
      ? "Pick at least one person"
      : "";

  return (
    <form
      noValidate
      aria-label={recurringId ? "Edit repeating bill" : "New repeating bill"}
      onSubmit={(e) => {
        e.preventDefault();
        setTried(true);
        if (
          !f.title.trim() ||
          !(cents && cents > 0) ||
          !Object.values(f.split).some((w) => w > 0)
        )
          return focusFirstInvalid(e.currentTarget);
        run(async () => {
          const body = {
            title: f.title,
            dayOfMonth: f.day,
            amountCents: cents,
            split: Object.fromEntries(
              Object.entries(f.split).filter(([, w]) => w > 0),
            ),
            payerMemberId: f.payer,
          };
          if (recurringId)
            await api("PATCH", `/api/recurring/${recurringId}`, body);
          else await api("POST", `/api/groups/${groupId}/recurring`, body);
          draft.drop();
          goWithToast(
            `/groups/${groupId}?tab=recurring`,
            `Saved ${f.title.trim()}`,
          );
        });
      }}
    >
      <div className="space-y-5">
        <Field
          label="Title"
          value={f.title}
          placeholder="e.g. Rent"
          error={titleError}
          onChange={(e) => set({ title: e.target.value })}
        />
        <SelectField
          label="Day of the month"
          value={f.day}
          onChange={(e) => set({ day: Number(e.target.value) })}
        >
          {Array.from({ length: 28 }, (_, i) => (
            <option key={i + 1} value={i + 1}>
              {i + 1}
            </option>
          ))}
        </SelectField>
        <div>
          <Field
            label="Usual amount"
            inputMode="decimal"
            placeholder="0.00"
            value={f.amount}
            error={amountError}
            onChange={(e) => set({ amount: e.target.value })}
          />
          <p className="mt-1 text-sm text-muted">
            From its day each month the bill shows as due, and someone adds it
            or skips it; nothing is added by itself. Adding it starts from this
            amount, and the amount follows what was last added.
          </p>
        </div>
        <div>
          <p className="label">Who pays it</p>
          <div
            className="flex flex-wrap gap-2"
            role="radiogroup"
            aria-label="Who pays it"
          >
            {members.map((m) => (
              <button
                key={m.id}
                type="button"
                role="radio"
                aria-checked={f.payer === m.id}
                className="chip"
                title={label(m)}
                onClick={() => set({ payer: m.id })}
              >
                <Avatar
                  name={m.name}
                  id={m.id}
                  placeholder={m.placeholder}
                  size="sm"
                />
                <PersonSpan name={label(m)} id={m.id} className="truncate" />
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="label">Split equally among</p>
          <div
            className="flex flex-wrap gap-2"
            role="group"
            aria-label="Split equally among"
            aria-invalid={splitError ? true : undefined}
            aria-describedby={splitError ? SPLIT_ERROR_ID : undefined}
          >
            {members.map((m) => {
              const on = (f.split[m.id] ?? 0) > 0;
              return (
                <button
                  key={m.id}
                  type="button"
                  className="chip"
                  title={label(m)}
                  aria-pressed={on}
                  onClick={() =>
                    set({ split: { ...f.split, [m.id]: on ? 0 : 1 } })
                  }
                >
                  <Avatar
                    name={m.name}
                    id={m.id}
                    placeholder={m.placeholder}
                    size="sm"
                  />
                  <PersonSpan name={label(m)} id={m.id} className="truncate" />
                </button>
              );
            })}
          </div>
          <ErrorText id={SPLIT_ERROR_ID}>{splitError}</ErrorText>
        </div>
      </div>
      <div className="docked-toolbar">
        <div className="mx-auto max-w-3xl">
          <button className="btn btn-primary w-full" disabled={busy}>
            {busy ? "Saving…" : "Save repeating bill"}
          </button>
          <ErrorText>{error}</ErrorText>
        </div>
      </div>
      {guard}
    </form>
  );
}
