import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { api } from "../client/api.ts";
import { NewToken, Token } from "../client/responses.ts";
import { copyOrSelect } from "../client/copy.ts";
import { toast } from "../client/toast.ts";
import { Icon } from "./icons.tsx";
import {
  ConfirmButton,
  ErrorText,
  Field,
  focusFirstInvalid,
  NAME_MAX,
  Skeleton,
  useAction,
} from "./ui.tsx";

const day = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

/** Personal access tokens for assistants using the /mcp endpoint. */
export default function AssistantAccess({
  initial,
}: {
  /** Rendered by the server so the list shows without a loading flash. */
  initial?: Token[];
}) {
  const [tokens, setTokens] = useState<Token[] | null>(initial ?? null);
  const [name, setName] = useState("");
  const [tried, setTried] = useState(false);
  const nameError = tried && !name.trim() ? "Give the token a name" : "";
  const [fresh, setFresh] = useState<string | null>(null);
  const [copyError, setCopyError] = useState("");
  const tokenRef = useRef<HTMLElement>(null);
  const mcpUrl = `${location.origin}/mcp`;
  const urlRef = useRef<HTMLElement>(null);
  const [urlCopyError, setUrlCopyError] = useState("");
  const load = useAction();
  const create = useAction();
  const refresh = () =>
    load.run(async () =>
      setTokens(await api("GET", "/api/tokens", undefined, z.array(Token))),
    );
  useEffect(() => {
    if (!initial) void refresh();
  }, []);
  const live = tokens?.filter((t) => !t.revoked) ?? [];

  return (
    <div className="card space-y-4 p-4">
      <div className="space-y-2 text-sm text-muted">
        <p>
          Let an AI assistant read and add bills as you. In its MCP settings,
          use this address:
        </p>
        <div className="flex items-center gap-2">
          <code
            ref={urlRef}
            className="min-w-0 flex-1 rounded-lg border border-line bg-surface px-3 py-2 font-mono break-all text-fg select-all"
            data-testid="mcp-url"
          >
            {mcpUrl}
          </code>
          <button
            type="button"
            className="btn btn-secondary px-3 text-sm"
            aria-label="Copy MCP address"
            onClick={async () => {
              setUrlCopyError("");
              if (await copyOrSelect(mcpUrl, urlRef.current))
                toast("Address copied");
              else
                setUrlCopyError(
                  "Couldn't copy automatically. The address is selected; copy it yourself.",
                );
            }}
          >
            <Icon name="copy" />
            Copy
          </button>
        </div>
        <ErrorText>{urlCopyError}</ErrorText>
        <p>
          with the header{" "}
          <code className="whitespace-nowrap">
            Authorization: Bearer &lt;token&gt;
          </code>
          .
        </p>
      </div>

      {fresh ? (
        <div className="space-y-2 rounded-lg border border-accent bg-accent-soft p-3">
          <p className="font-medium" role="status">
            Copy this token now. You won't see it again.
          </p>
          <code
            ref={tokenRef}
            className="block rounded-lg border border-line bg-surface p-3 font-mono text-sm break-all select-all"
            data-testid="new-token"
          >
            {fresh}
          </code>
          <div className="flex gap-2">
            <button
              type="button"
              className="btn btn-primary flex-1"
              onClick={async () => {
                setCopyError("");
                if (await copyOrSelect(fresh, tokenRef.current))
                  toast("Token copied");
                else
                  setCopyError(
                    "Couldn't copy automatically. The token is selected; copy it yourself.",
                  );
              }}
            >
              <Icon name="copy" />
              Copy
            </button>
            <button
              type="button"
              className="btn btn-secondary flex-1"
              onClick={() => {
                setFresh(null);
                setCopyError("");
              }}
            >
              Done
            </button>
          </div>
          <ErrorText>{copyError}</ErrorText>
        </div>
      ) : (
        <form
          className="space-y-3"
          aria-label="New token"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setTried(true);
            if (!name.trim()) return focusFirstInvalid(e.currentTarget);
            create.run(async () => {
              const t = await api("POST", "/api/tokens", { name }, NewToken);
              setFresh(t.token);
              setName("");
              setTried(false);
              setTokens((ts) => [t, ...(ts ?? [])]);
            });
          }}
        >
          <Field
            label="Token name"
            placeholder="e.g. Claude on my laptop"
            value={name}
            required
            error={nameError}
            maxLength={NAME_MAX}
            onChange={(e) => setName(e.target.value)}
          />
          <button className="btn btn-secondary w-full" disabled={create.busy}>
            <Icon name="token" />
            {create.busy ? "Creating…" : "Create token"}
          </button>
          <ErrorText>{create.error}</ErrorText>
        </form>
      )}

      <ErrorText>{load.error}</ErrorText>
      {tokens === null && !load.error && <Skeleton rows={1} />}
      {tokens && live.length === 0 && (
        <p className="flex items-center gap-2 text-sm text-muted">
          <Icon name="empty" />
          No tokens yet.
        </p>
      )}
      {live.length > 0 && (
        <ul className="divide-y divide-line" aria-label="Tokens">
          {live.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-2 py-3">
              <div className="min-w-0 flex-1 basis-48">
                <p className="truncate font-medium">{t.name}</p>
                <p className="text-sm text-muted">
                  <code>{t.prefix}…</code> · created {day(t.created)} ·{" "}
                  {t.lastUsed ? `last used ${day(t.lastUsed)}` : "never used"}
                </p>
              </div>
              <ConfirmButton
                compact
                label="Revoke"
                question={`Revoke "${t.name}"? Assistants using it stop working.`}
                onConfirm={async () => {
                  await api("DELETE", `/api/tokens/${t.id}`);
                  setTokens((ts) => ts?.filter((x) => x.id !== t.id) ?? null);
                  toast("Token revoked");
                }}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
