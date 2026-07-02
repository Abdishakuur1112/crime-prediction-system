-- ============================================================
-- MIGRATION-v84-overdue-alerts.sql
-- Cilad: alerts.category ENUM ma laha 'overdue' → overtime alert
--        DB-ga ma galo (#1265 Data truncated). Socket live shaqeeyaa
--        laakiin Alerts page-ka ma muuqdo.
-- Xal: 'overdue' ku dar ENUM-ka.
-- ============================================================

ALTER TABLE alerts
  MODIFY COLUMN category
  ENUM('new_report', 'critical', 'cluster', 'pending_review', 'overdue')
  DEFAULT 'new_report';

-- ============================================================
-- Hubi:
--   SHOW COLUMNS FROM alerts LIKE 'category';
--   → ENUM(...,'overdue') muuqdo
-- ============================================================
