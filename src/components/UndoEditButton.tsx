import { api } from "../client/api.ts";
import { goWithToast } from "../client/toast.ts";
import { ErrorText, useAction } from "./ui.tsx";

/** Put an expense back as it was before one edit, then reload this page with a toast. */
export default function UndoEditButton(props: {
  /** The edit's activity entry id. */
  auditId: number;
  /** Names the edit, for screen readers: "Undo this edit: You edited ...". */
  label: string;
}) {
  const { busy, error, run } = useAction();
  return (
    <div>
      <button
        type="button"
        className="btn btn-secondary"
        aria-label={props.label}
        disabled={busy}
        onClick={() =>
          run(async () => {
            await api("POST", `/api/audit/${props.auditId}/undo`);
            goWithToast(location.pathname + location.search, "Edit undone");
          })
        }
      >
        Undo this edit
      </button>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}
