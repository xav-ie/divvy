import { useEffect, useState } from "react";
import { api } from "../client/api.ts";
import {
  canPromptInstall,
  currentSubscription,
  enableNotifications,
  isInstalled,
  isIos,
  onPwaChange,
  promptInstall,
  pushSupported,
} from "../client/pwa.ts";
import { toast } from "../client/toast.ts";
import { Icon } from "./icons.tsx";
import { ErrorText, useAction } from "./ui.tsx";

/** When "Not now" was last tapped on this device, in epoch ms. */
const DISMISSED = {
  install: "divvy-install-dismissed",
  notify: "divvy-notify-dismissed",
} as const;
const SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;

type Offer = "install" | "ios" | "notify" | null;

/** Any "Not now" quiets the card for 14 days; the old "1" flag reads as long ago. */
const snoozed = () =>
  Object.values(DISMISSED).some(
    (key) => Date.now() - Number(localStorage.getItem(key)) < SNOOZE_MS,
  );

/** Notifications wherever this browser can push, else installing divvy. */
async function pick(): Promise<Offer> {
  if (snoozed()) return null;
  if (
    pushSupported() &&
    Notification.permission !== "denied" &&
    !(await currentSubscription())
  )
    return "notify";
  if (isInstalled()) return null;
  if (canPromptInstall()) return "install";
  return isIos() ? "ios" : null;
}

const COPY = {
  install: [
    "Install divvy",
    "Open it from your home screen like any other app.",
  ],
  ios: [
    "Add divvy to your Home Screen",
    "Tap Share, then Add to Home Screen, to get told when a bill you're on is added.",
  ],
  notify: ["Turn on notifications", "Get told when a bill you're on is added."],
} as const;

/** The dismissible offer to turn on notifications or install divvy; `compact` on an expense's page. */
export default function InstallBanner({ compact }: { compact?: boolean }) {
  const [offer, setOffer] = useState<Offer>(null);
  const { busy, error, run } = useAction();
  useEffect(() => {
    const update = () => void pick().then(setOffer);
    update();
    return onPwaChange(update);
  }, []);
  if (!offer) return null;

  const dismiss = () => {
    const which = offer === "notify" ? "notify" : "install";
    localStorage.setItem(DISMISSED[which], String(Date.now()));
    void api("POST", "/api/push/nudges", {
      event: "dismissed",
      offer: which,
    }).catch(() => {});
    setOffer(null);
  };
  const [title, text] = COPY[offer];

  return (
    <section
      className={
        compact
          ? "card mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 p-3"
          : "card mt-6 p-4"
      }
      aria-labelledby="install-banner"
      data-testid="install-banner"
    >
      <div className={compact ? "min-w-0 flex-1 basis-56 text-sm" : undefined}>
        <h2 id="install-banner" className="font-semibold">
          {title}
        </h2>
        <p className={compact ? "text-muted" : "mt-1 text-sm text-muted"}>
          {text}
        </p>
      </div>
      <div
        className={
          compact ? "flex grow gap-2 medium:grow-0" : "mt-3 flex gap-2"
        }
      >
        {offer !== "ios" && (
          <button
            type="button"
            className="btn btn-primary flex-1"
            disabled={busy}
            onClick={() =>
              run(async () => {
                if (offer === "install") {
                  await promptInstall();
                } else {
                  await enableNotifications();
                  toast("Notifications are on for this device");
                }
              })
            }
          >
            <Icon name={offer === "install" ? "install" : "notifications"} />
            {offer === "install" ? "Install" : "Turn on"}
          </button>
        )}
        <button
          type="button"
          className="btn btn-secondary flex-1"
          onClick={dismiss}
        >
          {offer === "ios" ? "Got it" : "Not now"}
        </button>
      </div>
      <ErrorText>{error}</ErrorText>
    </section>
  );
}
