-- Migration 009: Add password reset token columns to users
BEGIN;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS reset_token TEXT,
  ADD COLUMN IF NOT EXISTS reset_expires TIMESTAMPTZ;

COMMIT;
