-- ==========================================================
-- v17c Migration: Commander Workflow
-- Run via phpMyAdmin SQL tab
-- ==========================================================

USE crime_prediction_db;

-- 1) Add is_available to users
ALTER TABLE users ADD COLUMN is_available BOOLEAN DEFAULT TRUE;

-- 2) Expand crime_reports status to include commander workflow states
ALTER TABLE crime_reports 
  MODIFY COLUMN status ENUM(
    'open', 'dispatched', 'in_progress', 
    'pending_review', 'pending_officer_confirmation',
    'resolved', 'closed', 'disputed'
  ) DEFAULT 'open';

-- 3) commander_assignments table
CREATE TABLE IF NOT EXISTS commander_assignments (
  id INT PRIMARY KEY AUTO_INCREMENT,
  crime_report_id INT NOT NULL,
  commander_id INT NOT NULL,
  dispatched_by_officer_id INT NOT NULL,
  dispatch_notes TEXT,
  severity_at_dispatch ENUM('P1','P2','P3','P4') NOT NULL,
  response_deadline_minutes INT NOT NULL,
  status ENUM('dispatched','acknowledged','in_progress','completed','timed_out','reassigned') DEFAULT 'dispatched',
  dispatched_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  acknowledged_at TIMESTAMP NULL,
  completed_at TIMESTAMP NULL,
  completion_notes TEXT,
  is_reassignment BOOLEAN DEFAULT FALSE,
  previous_assignment_id INT NULL,
  FOREIGN KEY (crime_report_id) REFERENCES crime_reports(id) ON DELETE CASCADE,
  FOREIGN KEY (commander_id) REFERENCES users(id) ON DELETE RESTRICT,
  FOREIGN KEY (dispatched_by_officer_id) REFERENCES users(id) ON DELETE RESTRICT,
  FOREIGN KEY (previous_assignment_id) REFERENCES commander_assignments(id) ON DELETE SET NULL,
  INDEX idx_commander (commander_id, status),
  INDEX idx_report (crime_report_id),
  INDEX idx_status (status),
  INDEX idx_dispatched (dispatched_at)
) ENGINE=InnoDB;

-- 4) Insert sample commanders
INSERT IGNORE INTO users (service_id, full_name, email, password, role, rank, district_id, phone, is_active, is_available)
SELECT 'CMD-001', 'Captain Cumar Cabdi', 'cumar@spf.gov.so',
  '$2b$10$fAXK69LDmUYQDcnusSWR2.g0LZQDenN/OqsPFdPO0JoZW5ViQVmR6',
  'commander', 'Captain',
  (SELECT id FROM districts WHERE name = 'Hodan' LIMIT 1),
  '+252612345601', TRUE, TRUE;

INSERT IGNORE INTO users (service_id, full_name, email, password, role, rank, district_id, phone, is_active, is_available)
SELECT 'CMD-002', 'Captain Maxamed Cali', 'maxamed.cmd@spf.gov.so',
  '$2b$10$fAXK69LDmUYQDcnusSWR2.g0LZQDenN/OqsPFdPO0JoZW5ViQVmR6',
  'commander', 'Captain',
  (SELECT id FROM districts WHERE name = 'Hodan' LIMIT 1),
  '+252612345602', TRUE, TRUE;

INSERT IGNORE INTO users (service_id, full_name, email, password, role, rank, district_id, phone, is_active, is_available)
SELECT 'CMD-003', 'Captain Faadumo Xasan', 'faadumo.cmd@spf.gov.so',
  '$2b$10$fAXK69LDmUYQDcnusSWR2.g0LZQDenN/OqsPFdPO0JoZW5ViQVmR6',
  'commander', 'Captain',
  (SELECT id FROM districts WHERE name = 'Wadajir' LIMIT 1),
  '+252612345603', TRUE, TRUE;

-- 5) Verify
SELECT id, service_id, full_name, role, rank, district_id, is_available
FROM users 
WHERE role = 'commander';

SELECT 'Migration v17c complete' AS status;
