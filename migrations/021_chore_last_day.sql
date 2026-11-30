-- The "last day" push goes out once per turn, like the "your turn" one.
CREATE TABLE chore_end_reminders (
  chore_id INTEGER NOT NULL REFERENCES chores(id) ON DELETE CASCADE,
  turn_end TEXT NOT NULL,
  PRIMARY KEY (chore_id, turn_end)
);
