import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { api, errorMessage } from "../client/api.ts";
import { ExpenseMatch } from "../client/responses.ts";
import { formatDate } from "../client/format.ts";
import { formatCents } from "../domain/money.ts";
import { Icon } from "./icons.tsx";
import { ErrorText } from "./ui.tsx";

/** Typing in a field keeps its keys; "/" there is just a slash. */
function typing(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false;
  if (t.isContentEditable || t.tagName === "TEXTAREA" || t.tagName === "SELECT")
    return true;
  return (
    t instanceof HTMLInputElement &&
    !["checkbox", "radio", "button", "submit"].includes(t.type)
  );
}

/**
 * Quick find: "/" or Ctrl+K (Cmd+K on a Mac), pressed outside a text field,
 * opens a dialog that finds expenses by title as you type. Up and down move
 * through the matches, Enter opens the marked one, Escape closes. Answers
 * only from 600px up (the navigation rail and drawer); phones find from the
 * Activity page.
 */
export default function QuickFind() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [q, setQ] = useState("");
  const [found, setFound] = useState<{ q: string; rows: ExpenseMatch[] }>({
    q: "",
    rows: [],
  });
  const [error, setError] = useState("");
  const [active, setActive] = useState(0);
  const latest = useRef("");

  useEffect(() => {
    const wide = matchMedia("(min-width: 37.5rem)");
    const onKey = (e: KeyboardEvent) => {
      if (!wide.matches) return;
      const shortcut =
        (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey) ||
        (e.key.toLowerCase() === "k" && (e.ctrlKey || e.metaKey));
      if (!shortcut || e.defaultPrevented || e.repeat || typing(e.target))
        return;
      if (document.querySelector("dialog[open]")) return;
      e.preventDefault();
      dialog.current?.showModal();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const text = q.trim();
    latest.current = text;
    if (!text) {
      setFound({ q: "", rows: [] });
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const rows = await api(
          "GET",
          `/api/expenses/search?q=${encodeURIComponent(text)}`,
          undefined,
          z.array(ExpenseMatch),
        );
        if (latest.current !== text) return;
        setError("");
        setFound({ q: text, rows });
        setActive(0);
      } catch (err) {
        if (latest.current === text) setError(errorMessage(err));
      }
    }, 150);
    return () => clearTimeout(timer);
  }, [q]);

  const rows = found.rows;
  const optionId = (i: number) => `quick-find-${i}`;
  return (
    <dialog
      ref={dialog}
      aria-label="Find an expense"
      className="m-auto mt-[12vh] w-[min(36rem,calc(100%-2rem))] max-w-none overflow-hidden rounded-2xl bg-surface p-0 text-fg shadow-xl backdrop:bg-black/40"
      onClick={(e) => {
        if (e.target === dialog.current) dialog.current.close();
      }}
      onClose={() => setQ("")}
    >
      <form
        method="dialog"
        role="search"
        className="border-b border-line p-3"
        onSubmit={(e) => {
          e.preventDefault();
          const row = rows[active];
          if (row) location.assign(`/expenses/${row.id}`);
        }}
      >
        <div className="relative">
          <Icon
            name="search"
            className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted"
          />
          <input
            type="search"
            className="input pl-12"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
              e.preventDefault();
              if (!rows.length) return;
              const step = e.key === "ArrowDown" ? 1 : -1;
              setActive((a) => (a + step + rows.length) % rows.length);
            }}
            role="combobox"
            aria-label="Find an expense"
            aria-expanded={rows.length > 0}
            aria-controls="quick-find-results"
            aria-activedescendant={rows.length ? optionId(active) : undefined}
            aria-autocomplete="list"
            placeholder="Find an expense by title"
            autoComplete="off"
            autoFocus
          />
        </div>
      </form>
      <div
        id="quick-find-results"
        role="listbox"
        aria-label="Matching expenses"
        className="max-h-[60vh] overflow-y-auto"
      >
        {rows.map((e, i) => (
          <a
            key={e.id}
            id={optionId(i)}
            href={`/expenses/${e.id}`}
            role="option"
            tabIndex={-1}
            aria-selected={i === active}
            onMouseMove={() => setActive(i)}
            className="flex min-h-12 items-center gap-3 px-4 py-2 aria-selected:bg-accent-soft"
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{e.title}</span>
              <span className="block truncate text-sm text-muted">
                {formatDate(e.date)} · {e.groupName}
              </span>
            </span>
            <span className="shrink-0 font-medium">
              {formatCents(e.totalCents)}
            </span>
          </a>
        ))}
      </div>
      {error && (
        <div className="px-4 pb-3">
          <ErrorText>{error}</ErrorText>
        </div>
      )}
      {found.q && rows.length === 0 && !error && (
        <p
          className="flex items-center gap-3 px-4 py-3 text-muted"
          role="status"
        >
          <Icon name="empty" />
          No expense title has “{found.q}” in it.
        </p>
      )}
      <p className="border-t border-line px-4 py-2 text-sm text-muted">
        Up and down to choose, Enter to open, Esc to close
      </p>
    </dialog>
  );
}
