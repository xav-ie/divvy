import { api, errorMessage } from "./api.ts";
import { leave } from "./leave.ts";

const FLASH_KEY = "divvy-flash";

/** Undo a change: POST to `url` (a delete's restore; `method` DELETE takes back something new), then reload showing `done`. */
export interface Undo {
  url: string;
  done: string;
  method?: "POST" | "DELETE";
}

/** Show a short message, with an Undo button or a View link when given one. */
export function toast(message: string, undo?: Undo, link?: string): void {
  const host = document.getElementById("toasts");
  if (!host) return;
  const el = document.createElement("div");
  el.className = "snackbar";
  el.setAttribute("role", "status");
  const text = document.createElement("span");
  text.className = "flex-1 py-2";
  text.textContent = message;
  el.appendChild(text);
  if (undo) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "snackbar-action";
    const icon = document.getElementById("toast-undo-icon");
    if (icon instanceof HTMLTemplateElement)
      button.appendChild(icon.content.cloneNode(true));
    button.appendChild(document.createTextNode("Undo"));
    button.onclick = async () => {
      button.disabled = true;
      try {
        await api(undo.method ?? "POST", undo.url);
        goWithToast(location.pathname + location.search, undo.done);
      } catch (err) {
        text.textContent = `Couldn't undo: ${errorMessage(err)}`;
        button.remove();
      }
    };
    el.appendChild(button);
  }
  if (link) {
    const a = document.createElement("a");
    a.href = link;
    a.className = "snackbar-action";
    a.textContent = "View";
    el.appendChild(a);
  }
  host.replaceChildren(el);
  setTimeout(() => el.remove(), undo ? 10000 : 4000);
}

/**
 * Take down a plain toast (no Undo or View), so a "Saved" from an earlier
 * action doesn't sit over the error of a later one that failed.
 */
export function dismissPlainToast(): void {
  for (const el of document.querySelectorAll("#toasts .snackbar"))
    if (!el.querySelector(".snackbar-action")) el.remove();
}

/** Show `message` (and its Undo or View link) after navigating to `url`. */
export function goWithToast(
  url: string,
  message: string,
  undo?: Undo,
  link?: string,
): void {
  sessionStorage.setItem(FLASH_KEY, JSON.stringify({ message, undo, link }));
  leave(url);
}

/** Show a toast left by goWithToast on the previous page. */
export function showFlash(): void {
  const raw = sessionStorage.getItem(FLASH_KEY);
  if (!raw) return;
  sessionStorage.removeItem(FLASH_KEY);
  const { message, undo, link } = JSON.parse(raw) as {
    message: string;
    undo?: Undo;
    link?: string;
  };
  toast(message, undo, link);
}
