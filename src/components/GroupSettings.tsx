import { useState } from "react";
import { api } from "../client/api.ts";
import { goWithToast } from "../client/toast.ts";
import {
  ConfirmButton,
  ErrorText,
  Field,
  focusFirstInvalid,
  NAME_MAX,
  useAction,
} from "./ui.tsx";

/** The creator's group settings: emoji and name, and deleting the group. */
export default function GroupSettings(props: {
  groupId: number;
  name: string;
  emoji: string;
}) {
  const [name, setName] = useState(props.name);
  const [emoji, setEmoji] = useState(props.emoji);
  const [tried, setTried] = useState(false);
  const nameError = tried && !name.trim() ? "Give the group a name" : "";
  const { busy, error, run } = useAction();
  return (
    <div className="space-y-4">
      <form
        className="card space-y-3 p-4"
        aria-label="Group settings"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (!name.trim()) return focusFirstInvalid(e.currentTarget);
          run(async () => {
            await api("PATCH", `/api/groups/${props.groupId}`, {
              name,
              emoji,
            });
            goWithToast(`/groups/${props.groupId}`, "Group saved");
          });
        }}
      >
        <div className="flex gap-2">
          <Field
            label="Emoji"
            className="w-20 shrink-0"
            value={emoji}
            maxLength={16}
            onChange={(e) => setEmoji(e.target.value)}
          />
          <Field
            label="Group name"
            maxLength={NAME_MAX}
            className="flex-1"
            value={name}
            required
            error={nameError}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <button className="btn btn-primary w-full" disabled={busy}>
          {busy ? "Saving…" : "Save group"}
        </button>
        <ErrorText>{error}</ErrorText>
      </form>
      <ConfirmButton
        label="Delete group"
        question={`Delete ${props.name} with all its expenses and payments? This can't be undone.`}
        confirmLabel="Delete group"
        onConfirm={async () => {
          await api("DELETE", `/api/groups/${props.groupId}`);
          goWithToast("/groups", `Deleted ${props.name}`);
        }}
      />
    </div>
  );
}
