-- Removing a Venmo username keeps what was saved (username, lookup status,
-- photo key) as JSON so Undo can put it back without checking Venmo again.
-- Saving a new username clears it.
ALTER TABLE users ADD COLUMN venmo_removed TEXT;
