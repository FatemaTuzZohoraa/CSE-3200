-- 008: club-specific admin roles + achievement verification by DSW
-- DSW admin = users.role 'admin' (already labelled "Admin (DSW)" in the UI).
BEGIN;

-- 1. Member role / position inside a club
ALTER TABLE club_members ADD COLUMN IF NOT EXISTS member_role TEXT NOT NULL DEFAULT 'member';
ALTER TABLE club_members ADD COLUMN IF NOT EXISTS position TEXT;

ALTER TABLE club_members DROP CONSTRAINT IF EXISTS club_members_member_role_check;
ALTER TABLE club_members ADD CONSTRAINT club_members_member_role_check
    CHECK (member_role IN ('member', 'executive', 'treasurer', 'general_secretary',
                           'vice_president', 'admin', 'president'));

-- Current presidents become 'president' members (insert the row if missing)
INSERT INTO club_members (club_id, user_id, member_role)
SELECT l.club_id, l.user_id, 'president'
FROM club_leaderships l
WHERE l.ended_at IS NULL
ON CONFLICT (club_id, user_id) DO UPDATE SET member_role = 'president', left_at = NULL;

-- 2. Achievement verification
ALTER TABLE achievements ADD COLUMN IF NOT EXISTS user_id BIGINT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE achievements ADD COLUMN IF NOT EXISTS proof_url TEXT;
ALTER TABLE achievements ADD COLUMN IF NOT EXISTS status TEXT;
ALTER TABLE achievements ADD COLUMN IF NOT EXISTS rejection_reason TEXT;
ALTER TABLE achievements ADD COLUMN IF NOT EXISTS verified_by BIGINT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE achievements ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ;
ALTER TABLE achievements ADD COLUMN IF NOT EXISTS submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Existing (pre-workflow) rows were published already: keep them visible
UPDATE achievements SET status = 'verified', proof_url = COALESCE(proof_url, certificate_url)
WHERE status IS NULL;

ALTER TABLE achievements ALTER COLUMN status SET DEFAULT 'pending';
ALTER TABLE achievements ALTER COLUMN status SET NOT NULL;
ALTER TABLE achievements DROP CONSTRAINT IF EXISTS achievements_status_check;
ALTER TABLE achievements ADD CONSTRAINT achievements_status_check
    CHECK (status IN ('pending', 'verified', 'rejected'));

ALTER TABLE achievements ALTER COLUMN competition DROP NOT NULL;
ALTER TABLE achievements ALTER COLUMN rank_label DROP NOT NULL;

CREATE INDEX IF NOT EXISTS idx_achievements_status ON achievements(status);

-- 3. Notification type for DSW decisions / new submissions
ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_type_check
    CHECK (type IN ('club_event', 'registration_confirmed', 'payment_confirmed', 'payment_rejected',
                    'club_review', 'membership_decision', 'announcement', 'club_deletion',
                    'achievement_review'));

COMMIT;
