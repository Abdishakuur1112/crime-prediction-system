-- ============================================================
-- MIGRATION-v82-reset.sql
-- DATA RESET — operational data oo dhan dhaq (nadiifin)
-- ============================================================
-- LA ILAALINAYO (lama dhaqo):
--   * users          (staff: super_admin, admin, commander, officer)
--   * districts       (waxaa beddelaya script-ka districts)
--   * crime_types     (8 noocyada dembiga)
--
-- LA DHAQAYO (operational data):
--   * crime_reports, civilian_reports, commander_assignments
--   * case_history, activity_logs, alerts, audit_logs
--   * civilian_messages, chat_messages
--   * report_evidence, predictions, hotspots
--   * orders, order_recipients
--   * civilian_users (civilian accounts — self-registered)
-- ============================================================
-- ⚠️ DIGNIIN: Tani waa mid aan dib loo celin karin (irreversible).
--    Backup samee (mysqldump) ka hor haddii aad u baahan tahay.
-- ============================================================

SET FOREIGN_KEY_CHECKS = 0;

-- Operational / transactional data
TRUNCATE TABLE case_history;
TRUNCATE TABLE commander_assignments;
TRUNCATE TABLE report_evidence;
TRUNCATE TABLE predictions;
TRUNCATE TABLE alerts;
TRUNCATE TABLE civilian_messages;
TRUNCATE TABLE chat_messages;
TRUNCATE TABLE activity_logs;
TRUNCATE TABLE audit_logs;
TRUNCATE TABLE order_recipients;
TRUNCATE TABLE orders;
TRUNCATE TABLE hotspots;

-- Reports (after their dependents are cleared)
TRUNCATE TABLE civilian_reports;
TRUNCATE TABLE crime_reports;

-- Civilian accounts (self-registered public users)
TRUNCATE TABLE civilian_users;

SET FOREIGN_KEY_CHECKS = 1;

-- ============================================================
-- DHAMMAAD — operational data nadiif
-- Hubi (dhammaan waa 0):
--   SELECT COUNT(*) FROM crime_reports;
--   SELECT COUNT(*) FROM civilian_reports;
--   SELECT COUNT(*) FROM activity_logs;
-- Hubi staff sii joogaan:
--   SELECT id, full_name, role, service_id FROM users;
-- ============================================================
