-- =====================================================
-- Crime Prediction System Database Schema
-- Created for: Somali Police Force - Mogadishu
-- =====================================================

DROP DATABASE IF EXISTS crime_prediction_db;
CREATE DATABASE crime_prediction_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE crime_prediction_db;

-- =====================================================
-- 1. DISTRICTS TABLE
-- =====================================================
CREATE TABLE districts (
    id INT PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(100) NOT NULL UNIQUE,
    center_latitude DECIMAL(10, 7) NOT NULL,
    center_longitude DECIMAL(10, 7) NOT NULL,
    population INT DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_name (name)
) ENGINE=InnoDB;

-- =====================================================
-- 2. CRIME TYPES TABLE
-- =====================================================
CREATE TABLE crime_types (
    id INT PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(100) NOT NULL UNIQUE,
    category ENUM('violent', 'property', 'public_order', 'other') NOT NULL,
    severity_default ENUM('P1', 'P2', 'P3', 'P4') DEFAULT 'P3',
    description TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_category (category)
) ENGINE=InnoDB;

-- =====================================================
-- 3. USERS TABLE (Admin + Police Officers)
-- =====================================================
CREATE TABLE users (
    id INT PRIMARY KEY AUTO_INCREMENT,
    service_id VARCHAR(20) NOT NULL UNIQUE,
    full_name VARCHAR(150) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    phone VARCHAR(20),
    password VARCHAR(255) NOT NULL,
    role ENUM('admin', 'officer') NOT NULL DEFAULT 'officer',
    rank VARCHAR(50),
    district_id INT,
    is_active BOOLEAN DEFAULT TRUE,
    last_login TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (district_id) REFERENCES districts(id) ON DELETE SET NULL,
    INDEX idx_email (email),
    INDEX idx_role (role),
    INDEX idx_active (is_active)
) ENGINE=InnoDB;

-- =====================================================
-- 4. CRIME REPORTS TABLE
-- =====================================================
CREATE TABLE crime_reports (
    id INT PRIMARY KEY AUTO_INCREMENT,
    report_code VARCHAR(20) NOT NULL UNIQUE,
    reported_by INT NOT NULL,
    crime_type_id INT,
    crime_type_text VARCHAR(150) NOT NULL DEFAULT '',
    district_id INT NOT NULL,
    sector VARCHAR(150) NOT NULL DEFAULT 'Not specified',
    latitude DECIMAL(10, 7) NOT NULL,
    longitude DECIMAL(10, 7) NOT NULL,
    description TEXT NOT NULL,
    severity ENUM('P1', 'P2', 'P3', 'P4') NOT NULL,
    status ENUM('open', 'dispatched', 'in_progress', 'pending_review', 'resolved', 'closed') DEFAULT 'open',
    occurred_at DATETIME NOT NULL,
    reported_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    resolved_at TIMESTAMP NULL,
    resolved_by INT NULL,
    resolution_notes TEXT NULL,
    status_updated_at TIMESTAMP NULL,
    witnesses_count INT DEFAULT 0,
    casualties_count INT DEFAULT 0,
    estimated_loss_usd DECIMAL(10, 2) DEFAULT 0,
    FOREIGN KEY (reported_by) REFERENCES users(id) ON DELETE RESTRICT,
    FOREIGN KEY (resolved_by) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (crime_type_id) REFERENCES crime_types(id) ON DELETE SET NULL,
    FOREIGN KEY (district_id) REFERENCES districts(id) ON DELETE RESTRICT,
    INDEX idx_district (district_id),
    INDEX idx_severity (severity),
    INDEX idx_status (status),
    INDEX idx_occurred_at (occurred_at),
    INDEX idx_crime_type (crime_type_id)
) ENGINE=InnoDB;

-- =====================================================
-- 5. ALERTS TABLE
-- =====================================================
CREATE TABLE alerts (
    id INT PRIMARY KEY AUTO_INCREMENT,
    crime_report_id INT,
    recipient_user_id INT NOT NULL,
    message TEXT NOT NULL,
    alert_type ENUM('socket', 'sms', 'email') NOT NULL,
    category ENUM('new_report', 'critical', 'cluster', 'pending_review') DEFAULT 'new_report',
    district_id INT,
    is_read BOOLEAN DEFAULT FALSE,
    is_sent BOOLEAN DEFAULT FALSE,
    sent_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (crime_report_id) REFERENCES crime_reports(id) ON DELETE CASCADE,
    FOREIGN KEY (recipient_user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (district_id) REFERENCES districts(id) ON DELETE SET NULL,
    INDEX idx_recipient (recipient_user_id),
    INDEX idx_read (is_read),
    INDEX idx_created (created_at),
    INDEX idx_category (category)
) ENGINE=InnoDB;

-- =====================================================
-- 6. AI PREDICTIONS TABLE
-- =====================================================
CREATE TABLE predictions (
    id INT PRIMARY KEY AUTO_INCREMENT,
    district_id INT NOT NULL,
    predicted_crime_type_id INT,
    risk_score DECIMAL(4, 2) NOT NULL,
    risk_level ENUM('LOW', 'MEDIUM', 'HIGH', 'CRITICAL') NOT NULL,
    peak_hour_start INT,
    peak_hour_end INT,
    confidence DECIMAL(5, 2),
    forecast_horizon_hours INT DEFAULT 72,
    model_version VARCHAR(20) DEFAULT 'v1.0',
    generated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    valid_until TIMESTAMP NULL,
    FOREIGN KEY (district_id) REFERENCES districts(id) ON DELETE CASCADE,
    FOREIGN KEY (predicted_crime_type_id) REFERENCES crime_types(id) ON DELETE SET NULL,
    INDEX idx_district (district_id),
    INDEX idx_risk_level (risk_level),
    INDEX idx_generated (generated_at)
) ENGINE=InnoDB;

-- =====================================================
-- 7. HOTSPOTS TABLE (AI clusters)
-- =====================================================
CREATE TABLE hotspots (
    id INT PRIMARY KEY AUTO_INCREMENT,
    zone_code VARCHAR(20) NOT NULL,
    district_id INT NOT NULL,
    center_latitude DECIMAL(10, 7) NOT NULL,
    center_longitude DECIMAL(10, 7) NOT NULL,
    radius_meters INT DEFAULT 500,
    intensity DECIMAL(4, 2),
    incident_count INT DEFAULT 0,
    risk_level ENUM('LOW', 'MEDIUM', 'HIGH', 'CRITICAL') NOT NULL,
    generated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (district_id) REFERENCES districts(id) ON DELETE CASCADE,
    INDEX idx_district (district_id),
    INDEX idx_risk (risk_level)
) ENGINE=InnoDB;

-- =====================================================
-- 8. AUDIT LOG TABLE (system activity)
-- =====================================================
CREATE TABLE audit_logs (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT,
    action VARCHAR(100) NOT NULL,
    entity_type VARCHAR(50),
    entity_id INT,
    details TEXT,
    ip_address VARCHAR(45),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_user (user_id),
    INDEX idx_action (action),
    INDEX idx_created (created_at)
) ENGINE=InnoDB;

-- =====================================================
-- 9. CHAT MESSAGES TABLE (shared channel — all officers + admins)
-- =====================================================
CREATE TABLE chat_messages (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    message TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_created (created_at)
) ENGINE=InnoDB;
