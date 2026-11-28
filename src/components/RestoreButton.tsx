import { api } from "../client/api.ts";
import { goWithToast } from "../client/toast.ts";
import { Icon } from "./icons.tsx";
import { ErrorText, useAction } from "./ui.tsx";

/** Bring back a deleted expense or payment, then reload this page with a toast. */
export default function RestoreButton(props: {
  /** The restore endpoint, e.g. `/api/expenses/12/restore`. */
  url: string;
  /** Names what comes back, for screen readers: "Restore: You deleted ...". */
  label: string;
  done: string;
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
            await api("POST", props.url);
            goWithToast(location.pathname + location.search, props.done);
          })
        }
      >
        <Icon name="undo" />
        Restore
      </button>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}
