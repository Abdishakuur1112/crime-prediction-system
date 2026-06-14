-- ============================================================
-- MIGRATION v62 — Civilian Accounts + SMS OTP
-- Run gareey phpMyAdmin: database `crime_prediction_db`
-- ============================================================

CREATE TABLE IF NOT EXISTS civilian_users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(150) NOT NULL,
  phone VARCHAR(20) NOT NULL UNIQUE,          -- normalized: +2526XXXXXXXX / +2527XXXXXXXX
  password VARCHAR(255) NOT NULL,             -- bcryptjs hash
  is_verified TINYINT(1) NOT NULL DEFAULT 0,  -- 0 = OTP pending, 1 = verified
  otp_code VARCHAR(10) NULL,
  otp_expires_at DATETIME NULL,
  otp_attempts INT NOT NULL DEFAULT 0,        -- failed verify attempts (max 5)
  otp_last_sent_at DATETIME NULL,             -- resend cooldown (60s)
  otp_resend_count INT NOT NULL DEFAULT 0,    -- max 3 resends per cycle
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_login_at DATETIME NULL,
  INDEX idx_phone (phone)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Mustaqbalka (v63 — My Reports): civilian_reports waxaa lagu xidhi doonaa
-- account-ka. Column-kan hadda ayaan u diyaarinaynaa (NULL = anonymous OK):
ALTER TABLE civilian_reports
  ADD COLUMN civilian_user_id INT NULL DEFAULT NULL AFTER id,
  ADD INDEX idx_civilian_user (civilian_user_id);
