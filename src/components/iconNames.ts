/**
 * Every icon divvy draws, by what it means rather than what it shows.
 * icons.tsx (React islands) and Icon.astro (Astro pages) each map every
 * name to the same Lucide icon, so a page and an island show one meaning
 * the same way.
 */
export const ICON_NAMES = [
  // Navigation
  "home",
  "groups",
  "activity",
  "profile",
  "back",
  "forward",
  "expand",
  "more",
  "search",
  "settings",
  // Expenses and receipts
  "addExpense",
  "addItem",
  "scanReceipt",
  "camera",
  "attach",
  "file",
  "image",
  "download",
  "itemize",
  // Repeating bills
  "recurring",
  "billNow",
  "pause",
  "resume",
  "skip",
  // Money
  "settle",
  "payment",
  "venmo",
  "balances",
  "simplify",
  "settled",
  // People
  "addPerson",
  "renamePerson",
  "switchPerson",
  "email",
  "link",
  // Actions
  "edit",
  "delete",
  "remove",
  "undo",
  "copy",
  "check",
  // States and app settings
  "empty",
  "error",
  "offline",
  "install",
  "notifications",
  "notificationsOff",
  "update",
  "token",
  "signOut",
] as const;

export type IconName = (typeof ICON_NAMES)[number];
