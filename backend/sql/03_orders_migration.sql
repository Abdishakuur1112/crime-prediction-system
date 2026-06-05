-- =====================================================
-- v14: ORDERS FEATURE
-- Run this against your existing database:
--   mysql -u root crime_prediction_db < 03_orders_migration.sql
--
-- Or paste it into MySQL Workbench against crime_prediction_db.
-- =====================================================

USE crime_prediction_db;

CREATE TABLE IF NOT EXISTS orders (
    id INT PRIMARY KEY AUTO_INCREMENT,
    sender_id INT NOT NULL,
    subject VARCHAR(200) NOT NULL,
    message TEXT NOT NULL,
    priority ENUM('normal', 'urgent') DEFAULT 'normal',
    target_districts TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_sender (sender_id),
    INDEX idx_created (created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS order_recipients (
    id INT PRIMARY KEY AUTO_INCREMENT,
    order_id INT NOT NULL,
    officer_id INT NOT NULL,
    is_read BOOLEAN DEFAULT FALSE,
    read_at TIMESTAMP NULL,
    reply_status ENUM('pending', 'yes_sir', 'acknowledged', 'need_info') DEFAULT 'pending',
    reply_message TEXT,
    replied_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
    FOREIGN KEY (officer_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE KEY uniq_order_officer (order_id, officer_id),
    INDEX idx_officer (officer_id),
    INDEX idx_reply_status (reply_status)
) ENGINE=InnoDB;
