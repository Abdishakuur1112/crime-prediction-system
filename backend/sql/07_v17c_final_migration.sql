-- ==========================================================
-- v17c-final Migration: Case History Audit Trail
-- Run via phpMyAdmin SQL tab
-- ==========================================================

USE crime_prediction_db;

-- 1) Create case_history table for full audit trail
CREATE TABLE IF NOT EXISTS case_history (
  id INT PRIMARY KEY AUTO_INCREMENT,
  crime_report_id INT NOT NULL,
  actor_user_id INT,
  actor_full_name VARCHAR(100),
  actor_role VARCHAR(20),
  action_type VARCHAR(50) NOT NULL,
  from_status VARCHAR(50),
  to_status VARCHAR(50),
  comment TEXT,
  metadata JSON,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (crime_report_id) REFERENCES crime_reports(id) ON DELETE CASCADE,
  FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_report (crime_report_id, created_at),
  INDEX idx_actor (actor_user_id),
  INDEX idx_action (action_type)
) ENGINE=InnoDB;

-- 2) Verify
SELECT 'Migration complete' AS status,
       (SELECT COUNT(*) FROM case_history) AS history_entries;
