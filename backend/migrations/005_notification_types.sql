-- More notification types for real-time alerts.
-- Run ONCE: psql club_hub -v ON_ERROR_STOP=1 -f backend/migrations/005_notification_types.sql
BEGIN;

ALTER TABLE notifications DROP CONSTRAINT notifications_type_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_type_check
    CHECK (type IN ('club_event', 'registration_confirmed', 'payment_confirmed', 'payment_rejected',
                    'club_review', 'membership_decision', 'announcement'));

CREATE INDEX notifications_user_idx ON notifications (user_id, created_at DESC);

COMMIT;
