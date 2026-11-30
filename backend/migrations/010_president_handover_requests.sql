-- Migration 010: President handover / change requests (president applies to DSW to transfer presidency)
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
    'club_deletion',
    'achievement_review',
    'president_handover'
  ));

CREATE TABLE IF NOT EXISTS president_handover_requests (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  club_id BIGINT NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  requested_by BIGINT NOT NULL REFERENCES users(id),
  proposed_president_id BIGINT NOT NULL REFERENCES users(id),
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  admin_comment TEXT,
  reviewed_by BIGINT REFERENCES users(id),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT president_handover_requests_status_check
    CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled'))
);

CREATE UNIQUE INDEX IF NOT EXISTS one_pending_handover_per_club
  ON president_handover_requests(club_id) WHERE status = 'pending';

COMMIT;
