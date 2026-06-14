-- ============================================================
-- MIGRATION v63 — Civilian Portal (profile + My Reports)
-- Run gareey phpMyAdmin: database `crime_prediction_db` → SQL tab
-- ============================================================

ALTER TABLE civilian_users
  ADD COLUMN email VARCHAR(150) NULL DEFAULT NULL AFTER phone,
  ADD COLUMN avatar_path VARCHAR(255) NULL DEFAULT NULL AFTER email;

-- NOTE: civilian_reports.civilian_user_id waxaa lagu daray MIGRATION-v62.sql.
-- Haddii aanad v62 migration-ka run-gareyn, kani waa furaha (uncomment):
-- ALTER TABLE civilian_reports
--   ADD COLUMN civilian_user_id INT NULL DEFAULT NULL AFTER id,
--   ADD INDEX idx_civilian_user (civilian_user_id);
