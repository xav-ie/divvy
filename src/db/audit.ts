import type { Db } from "./connection.ts";
import { all, one, placeholders, run } from "./rows.ts";

type AuditAction = "create" | "update" | "delete" | "restore" | "undo";

export interface AuditEntry {
  id: number;
  groupId: number;
  userId: number;
  userName: string;
  action: AuditAction;
  /** "expense" or "payment" (other features may add more). */
  entity: string;
  entityId: number;
  /** Human sentence written at change time, e.g. `added "Dinner" ($133.12)`. */
  summary: string;
  created: string;
  /** The acting user's member id (null if they no longer have one). */
  actorMemberId: number | null;
  /** Payments: `{ fromMember, toMember, cents }`. */
  data: AuditData | null;
  /** No later entry is about the same thing. */
  latest: boolean;
  /** An expense `update` that kept the fields from before it, so it can be undone. */
  hasPrevious: boolean;
}

/** An entry with what its `update` replaced (JSON as written), or null. */
export interface AuditRecord extends AuditEntry {
  previous: unknown;
}

export interface AuditData {
  fromMember?: number;
  toMember?: number;
  cents?: number;
}

export function insertAudit(
  db: Db,
  a: Omit<
    AuditEntry,
    | "id"
    | "userName"
    | "created"
    | "actorMemberId"
    | "data"
    | "latest"
    | "hasPrevious"
  > & {
    data?: AuditData;
    /** Updates: the fields as they were before, to undo it with. */
    previous?: unknown;
  },
): void {
  run(
    db,
    "INSERT INTO audit (group_id, user_id, action, entity, entity_id, summary, data, previous) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    a.groupId,
    a.userId,
    a.action,
    a.entity,
    a.entityId,
    a.summary,
    a.data ? JSON.stringify(a.data) : null,
    a.previous === undefined ? null : JSON.stringify(a.previous),
  );
}

/** No later entry about the same thing: a delete like this is what left it deleted. */
const LATEST = `NOT EXISTS (SELECT 1 FROM audit b WHERE b.entity = a.entity AND b.entity_id = a.entity_id AND b.id > a.id)`;

const COLUMNS = `a.id, a.group_id AS groupId, a.user_id AS userId, u.name AS userName, a.action, a.entity,
  a.entity_id AS entityId, a.summary, a.created, m.id AS actorMemberId, a.data, ${LATEST} AS latest,
  a.previous IS NOT NULL AS hasPrevious`;
const FROM = `FROM audit a JOIN users u ON u.id = a.user_id LEFT JOIN members m ON m.user_id = a.user_id`;

type AuditRow = Omit<AuditEntry, "data" | "latest" | "hasPrevious"> & {
  data: string | null;
  latest: number;
  hasPrevious: number;
};

const entryOf = ({ data, latest, hasPrevious, ...r }: AuditRow) => ({
  ...r,
  data: data ? (JSON.parse(data) as AuditData) : null,
  latest: latest === 1,
  hasPrevious: hasPrevious === 1,
});

/** One entry with what it replaced; undefined when there is none. */
export function getAudit(db: Db, id: number): AuditRecord | undefined {
  const r = one<AuditRow & { previous: string | null }>(
    db,
    `SELECT ${COLUMNS}, a.previous ${FROM} WHERE a.id = ?`,
    id,
  );
  return r && { ...entryOf(r), previous: r.previous && JSON.parse(r.previous) };
}

/** The id of the newest `action` entry about one thing; undefined when there is none. */
export function latestAuditId(
  db: Db,
  action: AuditAction,
  entity: string,
  entityId: number,
): number | undefined {
  return one<{ id: number }>(
    db,
    "SELECT id FROM audit WHERE action = ? AND entity = ? AND entity_id = ? ORDER BY id DESC LIMIT 1",
    action,
    entity,
    entityId,
  )?.id;
}

/**
 * Newest first across the given groups. `before` (an entry id) pages: only
 * entries older than that one. `deleted` keeps only the deletes of expenses
 * and payments that are still deleted.
 */
export function listAudit(
  db: Db,
  groupIds: number[],
  opts: { limit: number; before?: number; deleted?: boolean },
): AuditEntry[] {
  if (groupIds.length === 0) return [];
  const where = [`a.group_id IN (${placeholders(groupIds.length)})`];
  const params: number[] = [...groupIds];
  if (opts.before !== undefined) {
    where.push(
      "(a.created, a.id) < (SELECT created, id FROM audit WHERE id = ?)",
    );
    params.push(opts.before);
  }
  if (opts.deleted)
    where.push(
      `a.action = 'delete' AND a.entity IN ('expense', 'payment') AND ${LATEST}`,
    );
  return all<AuditRow>(
    db,
    `SELECT ${COLUMNS} ${FROM}
       WHERE ${where.join(" AND ")} ORDER BY a.created DESC, a.id DESC LIMIT ?`,
    ...params,
    opts.limit,
  ).map(entryOf);
}

const TABLES = { expense: "expenses", payment: "payments" } as const;

/** Each existing row's `deleted_at` (null while live); hard deleted rows are absent. */
export function deletedAtOf(
  db: Db,
  entity: keyof typeof TABLES,
  ids: number[],
): Map<number, string | null> {
  if (ids.length === 0) return new Map();
  return new Map(
    all<{ id: number; deletedAt: string | null }>(
      db,
      `SELECT id, deleted_at AS deletedAt FROM ${TABLES[entity]} WHERE id IN (${placeholders(ids.length)})`,
      ...ids,
    ).map((r) => [r.id, r.deletedAt]),
  );
}
