import { z } from "zod";
import { SPLIT_TYPES } from "../../domain/types.ts";
import { newItem, type EditorState, type ItemState } from "./model.ts";

/**
 * The expense form as a draft (client/draft.ts): the editor state without
 * the items' render keys, which are new on every page load.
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
});
export type EditorDraft = z.output<typeof EditorDraft>;

const itemDraft = ({ key: _, ...item }: ItemState) => item;

export const toDraft = (s: EditorState): EditorDraft => ({
  ...s,
  single: itemDraft(s.single),
  items: s.items.map(itemDraft),
});

export const fromDraft = (d: EditorDraft): EditorState => ({
  ...d,
  single: newItem(d.single.who, d.single),
  items: d.items.map((it) => newItem(it.who, it)),
});
