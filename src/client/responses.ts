import { z } from "zod";
import { localDate } from "../services/schemas.ts";

/**
 * What the islands read back from the API, checked as it arrives (pass one
 * to `api`, client/api.ts): a server change that breaks a shape fails
 * loudly instead of drawing nonsense. Each lists only the fields islands
 * read; anything else in the response is dropped.
 */

const id = z.number().int().positive();
const cents = z.number().int();

/** GET /api/config. */
export const Config = z.object({ scan: z.boolean(), version: z.string() });

/** Anything returned as its new name: a group, a member, a linked account. */
export const Named = z.object({ name: z.string() });

/** POST /api/groups/[id]/payments. */
export const CreatedPayment = z.object({ id });

/** POST /api/groups. */
export const CreatedGroup = z.object({ id, name: z.string() });

/** The signed-in user: GET and PATCH /api/me, POST /api/me/venmo/refresh. */
export const Me = z.object({
  id,
  name: z.string(),
  memberId: id,
  venmo: z.string().nullable(),
  venmoStatus: z.enum(["found", "not_found", "unavailable"]).nullable(),
  hasVenmoAvatar: z.boolean(),
});
export type Me = z.output<typeof Me>;

/** POST /api/me/venmo/preview. */
export const VenmoPreview = z.object({
  previewId: z.string(),
  username: z.string(),
  link: z.string(),
  photoUrl: z.string().nullable(),
  found: z.boolean().nullable(),
  note: z.string().nullable(),
});
export type VenmoPreview = z.output<typeof VenmoPreview>;

/** PATCH /api/push: which pushes the user wants. */
export const NotifyPrefs = z.object({
  expenses: z.boolean(),
  payments: z.boolean(),
  chores: z.boolean(),
});
export type NotifyPrefs = z.output<typeof NotifyPrefs>;

/** GET /api/push: the key a device subscribes with. */
export const PushKey = z.object({ publicKey: z.string() });

/** An assistant access token, never its secret: GET /api/tokens. */
export const Token = z.object({
  id,
  name: z.string(),
  prefix: z.string(),
  created: z.string(),
  lastUsed: z.string().nullable(),
  revoked: z.string().nullable(),
});
export type Token = z.output<typeof Token>;

/** POST /api/tokens: the new token with its secret, shown once. */
export const NewToken = Token.extend({ token: z.string() });

/** One sign-in email; PATCH /api/me/emails/[id] returns the list. */
export const Email = z.object({
  id,
  email: z.string(),
  primary: z.boolean(),
});
export type Email = z.output<typeof Email>;

/** GET /api/me/emails. */
export const EmailList = z.object({
  emails: z.array(Email),
  canLink: z.boolean(),
});

/** POST /api/me/emails/link. */
export const LinkCode = z.object({ path: z.string(), expires: z.string() });

/** GET /api/expenses/search, one match. */
export const ExpenseMatch = z.object({
  id,
  title: z.string(),
  date: localDate,
  groupName: z.string(),
  totalCents: cents,
});
export type ExpenseMatch = z.output<typeof ExpenseMatch>;

/** GET /api/groups/[id]/recurring, one bill as the form edits it. */
export const RecurringBill = z.object({
  id,
  title: z.string(),
  dayOfMonth: z.number().int(),
  amountCents: cents,
  split: z.record(z.string(), z.number()),
  payerMemberId: id,
});

/** GET /api/groups/[groupId]/chores: what the chore form edits. */
export const ChoreList = z.object({
  chores: z.array(
    z.object({
      id,
      name: z.string(),
      instructions: z.string(),
      everyDays: z.number().int(),
      starts: localDate,
      ends: localDate.nullable(),
      rotation: z.array(id),
    }),
  ),
});

/** POST /api/receipts/scan and /api/receipts/[id]/scan. */
export const ScanResult = z.object({
  receiptId: id,
  merchant: z.string(),
  /** "" when the receipt shows none. */
  date: z.string(),
  items: z.array(
    z.object({ name: z.string(), quantity: z.number(), unitCents: cents }),
  ),
  taxCents: cents,
  tipCents: cents,
  discountCents: cents,
  totalCents: cents,
});
export type ScanResult = z.output<typeof ScanResult>;

/** POST /api/attachments (and an expense's attachments). */
export const UploadedAttachment = z.object({
  id,
  filename: z.string(),
  label: z.string().nullable(),
  mime: z.string(),
  size: z.number(),
});
export type UploadedAttachment = z.output<typeof UploadedAttachment>;
