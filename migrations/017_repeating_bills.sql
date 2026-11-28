-- Repeating bills never post on their own: each month from its day a
-- template is due until a person adds it (an expense linked by recurring_id
-- and recurring_month) or skips it (a row in recurring_skips).
ALTER TABLE expenses ADD COLUMN recurring_month TEXT;
UPDATE expenses SET recurring_month = substr(date, 1, 7) WHERE recurring_id IS NOT NULL;
CREATE TABLE recurring_skips (
  recurring_id INTEGER NOT NULL REFERENCES recurring(id) ON DELETE CASCADE,
  month TEXT NOT NULL,
  skipped_by INTEGER NOT NULL REFERENCES users(id),
  created TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (recurring_id, month)
);
-- Months up to the latest billed count as handled, so a template's first
-- month that can be due is the one after it. A month whose bill was deleted
-- (manual_month) is later than that, so it stays due.
UPDATE recurring
SET starts_month = strftime('%Y-%m', last_month || '-01', '+1 month')
WHERE last_month IS NOT NULL AND (starts_month IS NULL OR starts_month <= last_month);
UPDATE recurring SET starts_month = strftime('%Y-%m', 'now') WHERE starts_month IS NULL;
ALTER TABLE recurring DROP COLUMN last_month;
ALTER TABLE recurring DROP COLUMN manual_month;
-- The latest due month whose payer was sent a reminder push.
ALTER TABLE recurring ADD COLUMN reminded_month TEXT;
