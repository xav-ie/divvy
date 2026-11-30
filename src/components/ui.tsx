import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { errorMessage, OFFLINE, SESSION_EXPIRED } from "../client/api.ts";
import { isLeaving, leave } from "../client/leave.ts";
import { dismissPlainToast } from "../client/toast.ts";
import { NAME_MAX } from "../domain/limits.ts";
import type { IconName } from "./iconNames.ts";
import { Icon } from "./icons.tsx";

export { NAME_MAX };

/** Run an async action, tracking busy state and the error message to show inline. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(fn: () => Promise<void>): Promise<void> {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (err) {
      setError(errorMessage(err));
      dismissPlainToast();
    } finally {
      // Stay busy while a save navigates away, so a second tap can't resubmit.
      if (!isLeaving()) setBusy(false);
    }
  }
  return { busy, error, setError, run };
}

/** An error line led by the error icon, or the offline one when the server is out of reach. */
function ErrorLine({
  id,
  role,
  className = "",
  children,
}: {
  id?: string;
  role?: "alert";
  className?: string;
  children: ReactNode;
}) {
  return (
    <p
      id={id}
      role={role}
      className={`error flex items-start gap-2 ${className}`}
    >
      <Icon
        name={children === OFFLINE ? "offline" : "error"}
        size={18}
        className="mt-px"
      />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

/**
 * An error from the server or validation, announced to screen readers.
 * `id` lets the controls it is about point at it with aria-describedby.
 */
export function ErrorText({
  id,
  children,
}: {
  id?: string;
  children: ReactNode;
}) {
  if (!children) return null;
  if (children === SESSION_EXPIRED)
    return (
      <div role="alert" className="mt-2 flex flex-wrap items-center gap-2">
        <ErrorLine className="flex-1">{children}</ErrorLine>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => location.reload()}
        >
          <Icon name="update" />
          Reload
        </button>
      </div>
    );
  return (
    <ErrorLine id={id} role="alert" className="mt-2">
      {children}
    </ErrorLine>
  );
}

/** What can take focus inside a marked group of chips or radios. */
const FOCUSABLE =
  'input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * After a failed submit: focus the form's first control marked
 * `aria-invalid` and scroll it into view. A marked group (chips, radios)
 * hands focus to its checked option, else its first one. With no marked
 * control, the first alert scrolls into view instead. Waits a frame so the
 * marks from the render that shows the errors are in place.
 */
export function focusFirstInvalid(form: HTMLElement | null): void {
  requestAnimationFrame(() => {
    const bad = form?.querySelector<HTMLElement>('[aria-invalid="true"]');
    if (!bad)
      return form
        ?.querySelector('[role="alert"]')
        ?.scrollIntoView({ block: "center", behavior: "smooth" });
    const target = bad.matches(FOCUSABLE)
      ? bad
      : (bad.querySelector<HTMLElement>('[aria-checked="true"]') ??
        bad.querySelector<HTMLElement>(FOCUSABLE));
    target?.focus({ preventScroll: true });
    bad.scrollIntoView({ block: "center", behavior: "smooth" });
  });
}

/** Labelled text input with an inline error. */
export function Field({
  label,
  error,
  className,
  ...input
}: {
  /** Names inside go through PersonSpan, never as plain text. */
  label: React.ReactNode;
  error?: string;
} & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  // Count characters once a short limit (names) is close.
  const length = String(input.value ?? "").length;
  const near =
    input.maxLength !== undefined &&
    input.maxLength <= 100 &&
    length >= input.maxLength - 10;
  return (
    <div className={className}>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <input
        id={id}
        className="input"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-err` : undefined}
        {...input}
      />
      {error && (
        <ErrorLine id={`${id}-err`} className="mt-1">
          {error}
        </ErrorLine>
      )}
      {near && (
        <p className="mt-1 text-right text-sm text-muted" aria-live="polite">
          {length}/{input.maxLength} characters
        </p>
      )}
    </div>
  );
}

/**
 * Labelled select. `errorId` marks it invalid and points it at the error
 * it is part of (aria-describedby, like Field), which may be about more
 * than this one select, as with From and To being the same person.
 */
export function SelectField({
  label,
  errorId,
  className,
  children,
  ...select
}: {
  label: string;
  errorId?: string;
} & React.SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <select
        id={id}
        className="input"
        aria-invalid={errorId ? true : undefined}
        aria-describedby={errorId}
        {...select}
      >
        {children}
      </select>
    </div>
  );
}

/**
 * M3 switch: a native checkbox with the switch role over a 52x32 track and
 * a handle (global.css `.switch`). Put it in a `<label>` with its text.
 */
export function Switch({
  checked,
  onChange,
  disabled,
  name,
}: {
  checked: boolean;
  onChange: (on: boolean) => void;
  disabled?: boolean;
  name?: string;
}) {
  return (
    <span className="switch">
      <input
        type="checkbox"
        role="switch"
        className="switch-input"
        name={name}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="switch-handle" aria-hidden="true">
        <Icon name="check" size={16} className="switch-check" />
      </span>
    </span>
  );
}

/**
 * A ref that scrolls its element fully into view when `open` turns true;
 * html's scroll-padding keeps it clear of the sticky header and bottom bars.
 */
export function useReveal<T extends HTMLElement>(open: boolean) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (open)
      ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [open]);
  return ref;
}

/**
 * A destructive button that asks inline before acting (never a native confirm).
 * `onConfirm` errors show under the buttons.
 */
export function ConfirmButton({
  label,
  question,
  confirmLabel = label,
  onConfirm,
  className = "",
  compact = false,
  name,
  icon = "delete",
}: {
  label: string;
  question: string;
  confirmLabel?: string;
  onConfirm: () => Promise<void>;
  className?: string;
  /** A small button for rows; the question still opens full width. */
  compact?: boolean;
  /** Accessible name when the visible label is shorter (e.g. "Remove" for "Remove ana@x.com"). */
  name?: string;
  /** The leading icon: delete, or remove for taking something off a list. */
  icon?: IconName;
}) {
  const [asking, setAsking] = useState(false);
  const { busy, error, run } = useAction();
  const reveal = useReveal<HTMLDivElement>(asking);
  // Keyboard focus follows the swap: to Cancel on asking, back to the
  // button after Cancel, instead of dropping to the page.
  const cancel = useRef<HTMLButtonElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const asked = useRef(false);
  useEffect(() => {
    if (asking) cancel.current?.focus({ preventScroll: true });
    else if (asked.current) trigger.current?.focus({ preventScroll: true });
    asked.current = asking;
  }, [asking]);
  if (!asking)
    return (
      <div className={className}>
        <button
          ref={trigger}
          type="button"
          className={`btn btn-danger ${compact ? "px-3 text-sm" : "w-full"}`}
          aria-label={name}
          onClick={() => setAsking(true)}
        >
          <Icon name={icon} />
          {label}
        </button>
        <ErrorText>{error}</ErrorText>
      </div>
    );
  return (
    <div
      ref={reveal}
      className={`dialog p-5 ${compact ? "w-full basis-full" : ""} ${className}`}
      role="group"
      aria-label={question}
      onKeyDown={(e) => e.key === "Escape" && !busy && setAsking(false)}
    >
      <p className="mb-4">{question}</p>
      <div className="dialog-actions">
        <button
          ref={cancel}
          type="button"
          className="btn btn-ghost"
          onClick={() => setAsking(false)}
          disabled={busy}
        >
          Cancel
        </button>
        <button
          type="button"
          className="btn btn-danger-filled"
          disabled={busy}
          onClick={() =>
            run(async () => {
              await onConfirm();
              setAsking(false);
            })
          }
        >
          {busy ? "Working…" : confirmLabel}
        </button>
      </div>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}

/** Grey placeholder blocks shown while something loads. */
export function Skeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div aria-busy="true" aria-label="Loading" className="space-y-3">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton h-14" />
      ))}
    </div>
  );
}

/**
 * Guard a form with unsaved changes: in-app links ask inline (Keep editing /
 * Discard), and reloads, closes and browser back get the browser's own
 * beforeunload prompt. Render the returned element. `onDiscard` runs when
 * Discard is chosen, before leaving (to drop the form's draft).
 */
export function useLeaveGuard(
  dirty: boolean,
  onDiscard?: () => void,
): ReactNode {
  const [pending, setPending] = useState<string | null>(null);
  const keep = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!isLeaving()) e.preventDefault();
    };
    const onClick = (e: MouseEvent) => {
      if (isLeaving() || e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element).closest<HTMLAnchorElement>("a[href]");
      if (!a || a.target === "_blank" || a.origin !== location.origin) return;
      // A fragment on this page (Skip to content) leaves nothing.
      if (
        a.hash &&
        a.pathname === location.pathname &&
        a.search === location.search
      )
        return;
      e.preventDefault();
      setPending(a.href);
    };
    // Back/forward would swap pages client-side without asking; cancelling
    // the swap hands it to the browser, whose beforeunload prompt then asks.
    const onSwap = (e: Event) => {
      if (!isLeaving()) e.preventDefault();
    };
    addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    document.addEventListener("astro:before-preparation", onSwap);
    return () => {
      removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("astro:before-preparation", onSwap);
    };
  }, [dirty]);
  useEffect(() => keep.current?.focus(), [pending]);
  if (!pending) return null;
  // On body, so the scrim covers the app bar and the rail, not just main.
  return createPortal(
    <div
      className="scrim fixed inset-0 z-50 flex items-end justify-center p-4 md:items-center"
      onKeyDown={(e) => e.key === "Escape" && setPending(null)}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="leave-title"
        aria-describedby="leave-desc"
        className="dialog w-full max-w-sm p-6"
      >
        <h2 id="leave-title" className="headline">
          Leave without saving?
        </h2>
        <p id="leave-desc" className="mt-1 text-muted">
          What you entered on this page will be lost.
        </p>
        <div className="dialog-actions mt-6">
          <button
            ref={keep}
            type="button"
            className="btn btn-ghost"
            onClick={() => setPending(null)}
          >
            Keep editing
          </button>
          <button
            type="button"
            className="btn btn-ghost text-danger"
            onClick={() => {
              onDiscard?.();
              leave(pending);
            }}
          >
            Discard
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
