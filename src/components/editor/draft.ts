import { z } from "zod";
import { UploadedAttachment } from "../../client/responses.ts";
import { SPLIT_TYPES } from "../../domain/types.ts";
import { newItem, type EditorState, type ItemState } from "./model.ts";

/**
 * The expense form as a draft (client/draft.ts): the editor state without
 * the items' render keys, which are new on every page load, plus the files
 * already uploaded for it (by reference; they wait unlinked on the server).
 */

const typed = z.record(z.string(), z.string());

const ItemDraft = z.object({
  name: z.string(),
  qty: z.string(),
  price: z.string(),
  splitType: z.enum(SPLIT_TYPES),
  who: z.array(z.number()),
  values: typed,
});

const ExtraDraft = z.object({ value: z.string(), unit: z.enum(["$", "%"]) });

export const EditorDraft = z.object({
  title: z.string(),
  date: z.string(),
  itemize: z.boolean(),
  amount: z.string(),
  single: ItemDraft,
  items: z.array(ItemDraft).min(1),
  tax: ExtraDraft,
  tip: ExtraDraft,
  discount: ExtraDraft,
  several: z.boolean(),
  payer: z.number(),
  paid: typed,
  notes: z.string(),
  category: z.string().nullable(),
  receiptId: z.number().nullable(),
  creator: z.number(),
  attached: z.array(UploadedAttachment).default([]),
});
export type EditorDraft = z.output<typeof EditorDraft>;

const itemDraft = ({ key: _, ...item }: ItemState) => item;

export const toDraft = (
  s: EditorState,
  attached: UploadedAttachment[] = [],
): EditorDraft => ({
  ...s,
  attached,
  single: itemDraft(s.single),
  items: s.items.map(itemDraft),
});

export const fromDraft = ({ attached: _, ...d }: EditorDraft): EditorState => ({
  ...d,
  single: newItem(d.single.who, d.single),
  items: d.items.map((it) => newItem(it.who, it)),
});
