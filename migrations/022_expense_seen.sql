-- Per expense and member: when a push about it reached their device, when
-- they tapped it, and when they first opened the expense. First time wins.
CREATE TABLE expense_seen (
  expense_id INTEGER NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
  member_id INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  delivered_at TEXT,
  opened_at TEXT,
  viewed_at TEXT,
  PRIMARY KEY (expense_id, member_id)
);
