-- 013: Achievement deletion requests (club president requests deletion, DSW approves/rejects)
BEGIN;

CREATE TABLE IF NOT EXISTS achievement_deletion_requests (
    id                BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    achievement_id    BIGINT REFERENCES achievements(id) ON DELETE SET NULL,
    achievement_title TEXT   NOT NULL,
    club_id           BIGINT NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
    requested_by      BIGINT NOT NULL REFERENCES users(id),
    reason            TEXT   NOT NULL,
    status            TEXT   NOT NULL DEFAULT 'pending',
    admin_comment     TEXT,
    reviewed_by       BIGINT REFERENCES users(id),
    reviewed_at       TIMESTAMPTZ,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT achievement_deletion_requests_status_check
        CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled'))
);

CREATE UNIQUE INDEX IF NOT EXISTS one_pending_deletion_per_achievement
    ON achievement_deletion_requests(achievement_id)
    WHERE status = 'pending' AND achievement_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_ach_del_req_status
    ON achievement_deletion_requests(status, created_at DESC);

COMMIT;
