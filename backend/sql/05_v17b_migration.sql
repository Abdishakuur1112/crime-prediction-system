-- ==========================================================
-- v17b Migration: Civilian Portal
-- Run via phpMyAdmin SQL tab (database: crime_prediction_db)
-- ==========================================================

USE crime_prediction_db;

-- Civilian reports table
CREATE TABLE IF NOT EXISTS civilian_reports (
  id INT PRIMARY KEY AUTO_INCREMENT,
  submission_code VARCHAR(20) UNIQUE NOT NULL,
  
  -- PII (Super Admin only)
  full_name VARCHAR(100) NOT NULL,
  phone VARCHAR(20) NOT NULL,
  email VARCHAR(100) NOT NULL,
  ip_address VARCHAR(45),
  user_agent TEXT,
  
  -- Public-facing
  crime_type VARCHAR(200) NOT NULL,
  description TEXT NOT NULL,
  severity ENUM('CRITICAL', 'HIGH', 'MEDIUM', 'LOW') NOT NULL DEFAULT 'MEDIUM',
  district_id INT NOT NULL,
  sector VARCHAR(100),
  latitude DECIMAL(10,7) NOT NULL,
  longitude DECIMAL(10,7) NOT NULL,
  photo_path VARCHAR(500),
  
  -- Workflow
  status ENUM('pending', 'assigned', 'investigating', 'resolved', 'disputed', 'rejected') DEFAULT 'pending',
  crime_report_id INT NULL,
  assigned_officer_id INT NULL,
  rejected_reason TEXT,
  
  -- Feedback (civilian-side after resolution)
  feedback_satisfied BOOLEAN NULL,
  feedback_text TEXT,
  feedback_at TIMESTAMP NULL,
  
  -- Timestamps
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  resolved_at TIMESTAMP NULL,
  
  FOREIGN KEY (district_id) REFERENCES districts(id),
  FOREIGN KEY (crime_report_id) REFERENCES crime_reports(id) ON DELETE SET NULL,
  FOREIGN KEY (assigned_officer_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_status (status),
  INDEX idx_district (district_id),
  INDEX idx_code (submission_code),
  INDEX idx_severity (severity),
  INDEX idx_created (created_at)
) ENGINE=InnoDB;

-- Civilian status messages (in-app communication)
CREATE TABLE IF NOT EXISTS civilian_messages (
  id INT PRIMARY KEY AUTO_INCREMENT,
  civilian_report_id INT NOT NULL,
  sender_type ENUM('system', 'police', 'civilian') NOT NULL,
  sender_user_id INT NULL,
  sender_name VARCHAR(100),
  message TEXT NOT NULL,
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (civilian_report_id) REFERENCES civilian_reports(id) ON DELETE CASCADE,
  FOREIGN KEY (sender_user_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_report (civilian_report_id),
  INDEX idx_time (created_at)
) ENGINE=InnoDB;

-- Add crime_report flag for source tracking
ALTER TABLE crime_reports
  ADD COLUMN IF NOT EXISTS source ENUM('officer', 'civilian', 'system') DEFAULT 'officer',
  ADD COLUMN IF NOT EXISTS civilian_report_id INT NULL;

-- Verify
SELECT 
  (SELECT COUNT(*) FROM civilian_reports) as civilian_reports_count,
  (SELECT COUNT(*) FROM civilian_messages) as messages_count;
