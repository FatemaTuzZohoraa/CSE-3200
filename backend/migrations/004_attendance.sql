-- Attendance tracking: when a student was checked in, and by whom.
-- Run ONCE: psql club_hub -v ON_ERROR_STOP=1 -f backend/migrations/004_attendance.sql
BEGIN;

ALTER TABLE event_registrations
    ADD COLUMN attended_at   TIMESTAMPTZ,
    ADD COLUMN checked_in_by BIGINT REFERENCES users(id);

-- Existing 'attended' rows (if any) get a timestamp so the data stays consistent.
UPDATE event_registrations SET attended_at = registered_at WHERE status = 'attended' AND attended_at IS NULL;

COMMIT;
