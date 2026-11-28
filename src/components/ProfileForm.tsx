import { useState } from "react";
import { api } from "../client/api.ts";
import { Me } from "../client/responses.ts";
import { toast } from "../client/toast.ts";
import { ErrorText, Field, NAME_MAX, useAction } from "./ui.tsx";

/** Edit the signed-in user's display name. */
export default function ProfileForm({ name: initial }: { name: string }) {
  const [saved, setSaved] = useState(initial);
  const [name, setName] = useState(initial);
  // The saved name is never blank, so a blank field was emptied by hand.
  const nameError = name.trim() ? "" : "Enter your name";
  // Save once there is a change to save.
  const changed = !nameError && name.trim() !== saved;
  const { busy, error, run } = useAction();
  return (
    <form
      className="card space-y-3 p-4"
      aria-label="Profile"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!changed) return;
        run(async () => {
          const u = await api("PATCH", "/api/me", { name }, Me);
          setSaved(u.name);
          setName(u.name);
          toast("Name saved");
        });
      }}
    >
      <Field
        label="Your name"
        maxLength={NAME_MAX}
        value={name}
        required
        error={nameError}
        autoComplete="name"
        onChange={(e) => setName(e.target.value)}
      />
      <p className="text-sm text-muted">This is how your groups see you.</p>
      <button className="btn btn-primary w-full" disabled={busy || !changed}>
        {busy ? "Saving…" : "Save name"}
      </button>
      <ErrorText>{error}</ErrorText>
    </form>
  );
}
