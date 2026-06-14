-- ============================================================
-- MIGRATION v73 — Civilian Management (Super Admin)
-- Run gareey phpMyAdmin: crime_prediction_db → SQL tab
-- ============================================================

ALTER TABLE civilian_users
  ADD COLUMN is_suspended TINYINT(1) NOT NULL DEFAULT 0 AFTER is_verified;
