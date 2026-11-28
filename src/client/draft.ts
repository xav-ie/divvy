import { useEffect, useState } from "react";
import type { z } from "zod";

/**
 * Unsaved forms survive a reload: what is typed into a form (never files)
 * is kept in sessionStorage under its form and target, put back when the
 * form appears again, and dropped once saved, discarded, or put back as it
 * was. sessionStorage, not localStorage: a draft belongs to the tab it was
 * typed in, so it outlives a reload, or the phone dropping the page while
 * the camera is open, but not the tab, and two tabs editing one thing don't
 * restore each other's typing over a newer save.
 */

/** Where a form's draft is kept: `form` names the form, `target` what it adds to or edits. */
export const draftKey = (form: string, target: string | number): string =>
  `divvy-draft:${form}:${target}`;

/** A stored draft as `schema` reads it; null for none, a stale shape or text that isn't JSON. */
export function readDraft<S extends z.ZodType>(
  schema: S,
  raw: string | null,
): z.output<S> | null {
  if (raw === null) return null;
  try {
    const r = schema.safeParse(JSON.parse(raw));
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}

/** JSON with every object's keys in order, so equal values read the same. */
const canonical = (value: unknown): string =>
  JSON.stringify(value, (_, v: unknown) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.fromEntries(
          Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)),
        )
      : v,
  );

/** Whether two forms' values (plain JSON values) are the same, in any key order. */
export const sameValues = (a: unknown, b: unknown): boolean =>
  canonical(a) === canonical(b);

/** Keep (or with null, drop) a draft. Storage can be off (private modes) or full; a draft is only a nicety. */
export function store(key: string, value: string | null): void {
  try {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, value);
  } catch {
    // Not kept.
  }
}

/** The draft kept under `key`, as stored. */
export function stored(key: string): string | null {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

/**
 * Keep a form's `values` as a draft under `key` while they differ from
 * `initial` (what the form shows untouched). On first showing, a stored
 * draft that `schema` reads is handed to `restore`. `dirty` says there is
 * something unsaved (for the leave guard, ui.tsx `useLeaveGuard`); call
 * `drop` once a save went through, before navigating, or when the form is
 * discarded, to forget the draft and stop keeping one.
 */
export function useDraft<S extends z.ZodType>(
  key: string,
  schema: S,
  values: z.output<S>,
  initial: z.output<S>,
  restore: (draft: z.output<S>) => void,
): { dirty: boolean; drop: () => void } {
  /** The stored draft was looked at; until then there is nothing to write. */
  const [loaded, setLoaded] = useState(false);
  const [done, setDone] = useState(false);
  useEffect(() => {
    // After the first render, since the server draws the page without it.
    const draft = readDraft(schema, stored(key));
    if (draft === null) store(key, null);
    else if (!sameValues(draft, initial)) restore(draft);
    setLoaded(true);
    // Only as the form first appears.
  }, [key]);
  const dirty = loaded && !done && !sameValues(values, initial);
  const json = JSON.stringify(values);
  useEffect(() => {
    if (loaded && !done) store(key, dirty ? json : null);
  }, [loaded, done, key, dirty, json]);
  return {
    dirty,
    drop: () => {
      store(key, null);
      setDone(true);
    },
  };
}
