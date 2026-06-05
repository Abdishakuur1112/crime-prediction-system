// =====================================================
// v17a MIGRATION SCRIPT
//
// Usage:
//   cd backend
//   node run-v17a-migration.js
//
// This connects using the SAME credentials as your
// running backend (.env file).
// =====================================================

require('dotenv').config();
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');

(async () => {
  let conn;
  try {
    console.log('🔌 Connecting to MySQL...');
    conn = await mysql.createConnection({
      host: process.env.DB_HOST || 'localhost',
      port: process.env.DB_PORT || 3306,
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME || 'crime_prediction_db',
      multipleStatements: true,
    });
    console.log('✅ Connected to', process.env.DB_NAME);

    // 1) Expand role ENUM
    console.log('\n📋 Step 1: Expanding users.role ENUM...');
    await conn.query(`
      ALTER TABLE users
      MODIFY COLUMN role ENUM('super_admin', 'admin', 'commander', 'officer') NOT NULL DEFAULT 'officer'
    `);
    console.log('   ✓ Done.');

    // 2) Add new columns (one at a time, catching "already exists" errors)
    console.log('\n📋 Step 2: Adding new columns to users...');
    const newColumns = [
      ['last_active_at',        'TIMESTAMP NULL DEFAULT NULL'],
      ['is_suspended',          'BOOLEAN DEFAULT FALSE'],
      ['suspended_at',          'TIMESTAMP NULL DEFAULT NULL'],
      ['suspended_reason',      'VARCHAR(500) NULL'],
      ['created_by_user_id',    'INT NULL'],
      ['password_changed_at',   'TIMESTAMP NULL DEFAULT NULL'],
      ['must_change_password',  'BOOLEAN DEFAULT FALSE'],
    ];
    for (const [col, def] of newColumns) {
      try {
        await conn.query(`ALTER TABLE users ADD COLUMN ${col} ${def}`);
        console.log(`   ✓ Added column: ${col}`);
      } catch (err) {
        if (err.code === 'ER_DUP_FIELDNAME') {
          console.log(`   ⊙ Column already exists: ${col}`);
        } else throw err;
      }
    }

    // 3) Create activity_logs table
    console.log('\n📋 Step 3: Creating activity_logs table...');
    await conn.query(`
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
      ) ENGINE=InnoDB
    `);
    console.log('   ✓ Done.');

    // 4) Create default Super Admin
    console.log('\n📋 Step 4: Creating default Super Admin...');
    const password = 'SuperSecure@SPF2026';
    const hash = await bcrypt.hash(password, 10);
    
    const [existing] = await conn.query(
      `SELECT id FROM users WHERE email = 'superadmin@spf.gov.so' LIMIT 1`
    );
    
    if (existing.length === 0) {
      await conn.query(
        `INSERT INTO users (
          service_id, full_name, email, password, role, rank,
          district_id, badge_number, phone, is_active, must_change_password
        ) VALUES (
          'SUPER-001', 'System Administrator', 'superadmin@spf.gov.so',
          ?, 'super_admin', 'Director General',
          NULL, 'SPF-SA-001', '+252612000001', TRUE, TRUE
        )`,
        [hash]
      );
      console.log('   ✓ Super Admin created.');
      console.log('   📧 Email: superadmin@spf.gov.so');
      console.log('   🔑 Password: SuperSecure@SPF2026');
    } else {
      console.log('   ⊙ Super Admin already exists.');
    }

    // Verify
    const [counts] = await conn.query(
      `SELECT role, COUNT(*) as count FROM users GROUP BY role ORDER BY 
       FIELD(role, 'super_admin', 'admin', 'commander', 'officer')`
    );
    console.log('\n📊 Current users by role:');
    counts.forEach(r => console.log(`   ${r.role}: ${r.count}`));

    console.log('\n🎉 Migration v17a complete!');
    console.log('\n⚠️  IMPORTANT:');
    console.log('   1. Replace the file changes (api.js, App.js, DashboardLayout.js, server.js, authController.js)');
    console.log('   2. Restart backend');
    console.log('   3. Login with: superadmin@spf.gov.so / SuperSecure@SPF2026');
  } catch (err) {
    console.error('\n❌ Migration failed:', err.message);
    process.exit(1);
  } finally {
    if (conn) await conn.end();
  }
})();
