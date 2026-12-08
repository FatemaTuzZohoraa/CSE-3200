-- 012: Support linking multiple students (by roll/email -> user_id) to an achievement
BEGIN;

CREATE TABLE IF NOT EXISTS achievement_students (
    achievement_id BIGINT NOT NULL REFERENCES achievements(id) ON DELETE CASCADE,
    user_id        BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (achievement_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_achievement_students_user ON achievement_students(user_id);

-- Backfill existing single-student links
INSERT INTO achievement_students (achievement_id, user_id)
SELECT id, user_id
FROM achievements
WHERE user_id IS NOT NULL
ON CONFLICT DO NOTHING;

COMMIT;
