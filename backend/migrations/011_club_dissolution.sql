BEGIN;

-- Why was an event cancelled?
ALTER TABLE events ADD COLUMN IF NOT EXISTS cancellation_reason TEXT;
UPDATE events SET cancellation_reason = 'organizer_cancelled'
 WHERE status = 'cancelled' AND cancellation_reason IS NULL;
ALTER TABLE events DROP CONSTRAINT IF EXISTS events_cancellation_reason_check;
ALTER TABLE events ADD CONSTRAINT events_cancellation_reason_check
  CHECK (cancellation_reason IS NULL
         OR cancellation_reason IN ('organizer_cancelled', 'club_dissolved'));

-- Clubs can now be dissolved (row kept, nothing deleted)
ALTER TABLE clubs ADD COLUMN IF NOT EXISTS dissolved_at TIMESTAMPTZ;
ALTER TABLE clubs DROP CONSTRAINT IF EXISTS clubs_status_check;
ALTER TABLE clubs ADD CONSTRAINT clubs_status_check
  CHECK (status IN ('pending', 'approved', 'rejected', 'suspended', 'dissolved'));

-- A dissolved club keeps its name, so only non-dissolved clubs must be unique
ALTER TABLE clubs DROP CONSTRAINT IF EXISTS clubs_name_key;
CREATE UNIQUE INDEX IF NOT EXISTS clubs_name_active_key
  ON clubs (name) WHERE status <> 'dissolved';

COMMIT;