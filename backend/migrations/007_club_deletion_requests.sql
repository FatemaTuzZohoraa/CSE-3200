-- Migration 007: Club deletion requests (president asks DSW to delete club)
BEGIN;

ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_type_check
  CHECK (type IN (
    'club_event',
    'registration_confirmed',
    'payment_confirmed',
    'payment_rejected',
    'club_review',
    'membership_decision',
    'announcement',
    'club_deletion'
  ));

ALTER TABLE club_status_history DROP CONSTRAINT IF EXISTS history_action_check;
ALTER TABLE club_status_history ADD CONSTRAINT history_action_check
  CHECK (action IN (
    'submitted',
    'resubmitted',
    'approved',
    'rejected',
    'suspended',
    'reinstated',
    'presidency_transferred',
    'deletion_requested',
    'deletion_cancelled',
    'deletion_rejected'
  ));

CREATE TABLE IF NOT EXISTS club_deletion_requests (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  club_id BIGINT NOT NULL REFERENCES clubs(id),
  requested_by BIGINT NOT NULL REFERENCES users(id),
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  admin_comment TEXT,
  reviewed_by BIGINT REFERENCES users(id),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT club_deletion_requests_status_check
    CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled'))
);

ALTER TABLE club_deletion_requests DROP CONSTRAINT IF EXISTS club_deletion_requests_status_check;
ALTER TABLE club_deletion_requests ADD CONSTRAINT club_deletion_requests_status_check
  CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled'));

CREATE UNIQUE INDEX IF NOT EXISTS one_pending_deletion_per_club
  ON club_deletion_requests(club_id) WHERE status = 'pending';

COMMIT;
