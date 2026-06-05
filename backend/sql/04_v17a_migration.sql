-- ==========================================================
-- v17a Migration: Super Admin + Activity Logs + Role expansion
-- Run this via phpMyAdmin SQL tab (database: crime_prediction_db)
-- ==========================================================

USE crime_prediction_db;

-- 1) Expand users.role ENUM to include super_admin and commander
ALTER TABLE users 
  MODIFY COLUMN role ENUM('super_admin', 'admin', 'commander', 'officer') NOT NULL DEFAULT 'officer';

-- 2) Add new columns to users table
ALTER TABLE users 
  ADD COLUMN IF NOT EXISTS last_active_at TIMESTAMP NULL DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS is_suspended BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMP NULL DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS suspended_reason VARCHAR(500) NULL,
  ADD COLUMN IF NOT EXISTS created_by_user_id INT NULL,
  ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMP NULL DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN DEFAULT FALSE;

-- 3) Create activity_logs table
CREATE TABLE IF NOT EXISTS activity_logs (
  id INT PRIMARY KEY AUTO_INCREMENT,
  user_id INT NULL,
  user_full_name VARCHAR(100),
  user_role VARCHAR(20),
  action_type VARCHAR(50) NOT NULL,
  action_description TEXT,
  target_type VARCHAR(50),
  target_id INT,
  target_label VARCHAR(200),
  details JSON,
  ip_address VARCHAR(45),
  user_agent TEXT,
  status ENUM('success', 'failure') DEFAULT 'success',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_user (user_id),
  INDEX idx_action (action_type),
  INDEX idx_target (target_type, target_id),
  INDEX idx_time (created_at),
  INDEX idx_status (status)
) ENGINE=InnoDB;

-- 4) Insert default Super Admin user
-- Password: SuperSecure@SPF2026
-- Bcrypt hash generated for above password (cost 10)
INSERT IGNORE INTO users (
  service_id, full_name, email, password, role, rank,
  district_id, badge_number, phone, is_active, must_change_password, created_at
) VALUES (
  'SUPER-001',
  'System Administrator',
  'superadmin@spf.gov.so',
  '$2b$10$fAXK69LDmUYQDcnusSWR2.g0LZQDenN/OqsPFdPO0JoZW5ViQVmR6',
  'super_admin',
  'Director General',
  NULL,
  'SPF-SA-001',
  '+252612000001',
  TRUE,
  TRUE,
  NOW()
);

-- 5) Set existing admin's created_by to super admin (for audit chain)
UPDATE users 
SET created_by_user_id = (SELECT id FROM (SELECT id FROM users WHERE role='super_admin' LIMIT 1) AS sa)
WHERE role IN ('admin', 'officer', 'commander') AND created_by_user_id IS NULL;

-- 6) Verify
SELECT id, service_id, full_name, role, is_suspended 
FROM users 
ORDER BY 
  FIELD(role, 'super_admin', 'admin', 'commander', 'officer'),
  id;
