-- v50: Multi-evidence support (photos, video, audio, documents)
-- Run this in phpMyAdmin on the crime prediction database.

CREATE TABLE IF NOT EXISTS report_evidence (
  id INT AUTO_INCREMENT PRIMARY KEY,
  civilian_report_id INT NULL,
  crime_report_id INT NULL,
  file_path VARCHAR(255) NOT NULL,
  file_type ENUM('image','video','audio','document') NOT NULL DEFAULT 'image',
  original_name VARCHAR(255) NULL,
  uploaded_by_user_id INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_evidence_civilian (civilian_report_id),
  INDEX idx_evidence_crime (crime_report_id)
);
