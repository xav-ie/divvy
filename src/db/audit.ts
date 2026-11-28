import type { Db } from "./connection.ts";
import { all, placeholders, run } from "./rows.ts";

type AuditAction = "create" | "update" | "delete" | "restore";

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
    "id" | "userName" | "created" | "actorMemberId" | "data" | "latest"
  > & { data?: AuditData },
): void {
  run(
    db,
    "INSERT INTO audit (group_id, user_id, action, entity, entity_id, summary, data) VALUES (?, ?, ?, ?, ?, ?, ?)",
    a.groupId,
    a.userId,
    a.action,
    a.entity,
    a.entityId,
    a.summary,
    a.data ? JSON.stringify(a.data) : null,
  );
}

/** No later entry about the same thing: a delete like this is what left it deleted. */
const LATEST = `NOT EXISTS (SELECT 1 FROM audit b WHERE b.entity = a.entity AND b.entity_id = a.entity_id AND b.id > a.id)`;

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
  return all<
    Omit<AuditEntry, "data" | "latest"> & {
      data: string | null;
      latest: number;
    }
  >(
    db,
    `SELECT a.id, a.group_id AS groupId, a.user_id AS userId, u.name AS userName, a.action, a.entity,
       a.entity_id AS entityId, a.summary, a.created, m.id AS actorMemberId, a.data, ${LATEST} AS latest
       FROM audit a JOIN users u ON u.id = a.user_id LEFT JOIN members m ON m.user_id = a.user_id
       WHERE ${where.join(" AND ")} ORDER BY a.created DESC, a.id DESC LIMIT ?`,
    ...params,
    opts.limit,
  ).map((r) => ({
    ...r,
    data: r.data ? (JSON.parse(r.data) as AuditData) : null,
    latest: r.latest === 1,
  }));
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
