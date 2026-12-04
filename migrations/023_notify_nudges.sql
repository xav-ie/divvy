-- Per user: the last time they said "Not now" to the install or notifications
-- card (and which), and the last time a browser of theirs blocked
-- notifications when asked. Turning notifications on clears the row.
CREATE TABLE notify_nudges (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  dismissed_at TEXT,
  dismissed_offer TEXT CHECK (dismissed_offer IN ('install', 'notify')),
  blocked_at TEXT
);
