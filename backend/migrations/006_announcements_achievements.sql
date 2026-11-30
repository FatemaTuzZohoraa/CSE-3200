-- Club announcements + achievements.
-- Run ONCE: psql club_hub -v ON_ERROR_STOP=1 -f backend/migrations/006_announcements_achievements.sql
BEGIN;

-- An announcement now belongs to a club (NULL = a site-wide announcement by an admin)
ALTER TABLE announcements ADD COLUMN club_id BIGINT REFERENCES clubs(id);
CREATE INDEX announcements_club_idx ON announcements (club_id, created_at DESC);

CREATE TABLE achievements (
    id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    club_id         BIGINT      NOT NULL REFERENCES clubs(id),
    title           TEXT        NOT NULL,
    competition     TEXT        NOT NULL,
    rank_label      TEXT        NOT NULL,
    description     TEXT        NOT NULL,
    achieved_on     DATE        NOT NULL,
    level           TEXT        NOT NULL DEFAULT 'national',
    certificate_url TEXT,
    created_by      BIGINT      NOT NULL REFERENCES users(id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT achievements_level_check
        CHECK (level IN ('university', 'national', 'international'))
);
CREATE INDEX achievements_club_idx ON achievements (club_id, achieved_on DESC);

COMMIT;
