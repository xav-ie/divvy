-- Edits can be undone: an expense's `update` entry keeps the fields it had
-- before (JSON, `previous`), and undoing records an `undo` entry. SQLite
-- can't change a CHECK in place, so the table is rebuilt; nothing references it.
CREATE TABLE audit_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id INTEGER NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id),
  action TEXT NOT NULL CHECK (action IN ('create', 'update', 'delete', 'restore', 'undo')),
  entity TEXT NOT NULL,
  entity_id INTEGER NOT NULL,
  summary TEXT NOT NULL,
  created TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  data TEXT,
  previous TEXT
);
INSERT INTO audit_new (id, group_id, user_id, action, entity, entity_id, summary, created, data)
  SELECT id, group_id, user_id, action, entity, entity_id, summary, created, data FROM audit;
DROP TABLE audit;
ALTER TABLE audit_new RENAME TO audit;
CREATE INDEX audit_group_created ON audit(group_id, created);
