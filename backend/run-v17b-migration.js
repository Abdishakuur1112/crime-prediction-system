require('dotenv').config();
const mysql = require('mysql2/promise');

(async () => {
  let conn;
  try {
    console.log('🔌 Connecting to MySQL...');
    conn = await mysql.createConnection({
      host: process.env.DB_HOST || 'localhost',
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME || 'crime_prediction_db',
    });
    console.log('✅ Connected to', process.env.DB_NAME);

    // 1) Civilian reports table
    console.log('\n📋 Step 1: Creating civilian_reports table...');
    await conn.query(`
      CREATE TABLE IF NOT EXISTS civilian_reports (
        id INT PRIMARY KEY AUTO_INCREMENT,
        submission_code VARCHAR(20) UNIQUE NOT NULL,
        full_name VARCHAR(100) NOT NULL,
        phone VARCHAR(20) NOT NULL,
        email VARCHAR(100) NOT NULL,
        ip_address VARCHAR(45),
        user_agent TEXT,
        crime_type VARCHAR(200) NOT NULL,
        description TEXT NOT NULL,
        severity ENUM('CRITICAL', 'HIGH', 'MEDIUM', 'LOW') NOT NULL DEFAULT 'MEDIUM',
        district_id INT NOT NULL,
        sector VARCHAR(100),
        latitude DECIMAL(10,7) NOT NULL,
        longitude DECIMAL(10,7) NOT NULL,
        photo_path VARCHAR(500),
        status ENUM('pending', 'assigned', 'investigating', 'resolved', 'disputed', 'rejected') DEFAULT 'pending',
        crime_report_id INT NULL,
        assigned_officer_id INT NULL,
        rejected_reason TEXT,
        feedback_satisfied BOOLEAN NULL,
        feedback_text TEXT,
        feedback_at TIMESTAMP NULL,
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
      ) ENGINE=InnoDB
    `);
    console.log('   ✓ Done.');

    // 2) Civilian messages table
    console.log('\n📋 Step 2: Creating civilian_messages table...');
    await conn.query(`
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
      ) ENGINE=InnoDB
    `);
    console.log('   ✓ Done.');

    // 3) Add source columns to crime_reports
    console.log('\n📋 Step 3: Adding source columns to crime_reports...');
    const newCols = [
      ['source', "ENUM('officer', 'civilian', 'system') DEFAULT 'officer'"],
      ['civilian_report_id', 'INT NULL'],
    ];
    for (const [col, def] of newCols) {
      try {
        await conn.query(`ALTER TABLE crime_reports ADD COLUMN ${col} ${def}`);
        console.log(`   ✓ Added: ${col}`);
      } catch (err) {
        if (err.code === 'ER_DUP_FIELDNAME') {
          console.log(`   ⊙ Already exists: ${col}`);
        } else throw err;
      }
    }

    // 4) Verify
    const [counts] = await conn.query(`
      SELECT
        (SELECT COUNT(*) FROM civilian_reports) AS civilians,
        (SELECT COUNT(*) FROM civilian_messages) AS messages
    `);
    console.log('\n📊 Counts:');
    console.log(`   civilian_reports: ${counts[0].civilians}`);
    console.log(`   civilian_messages: ${counts[0].messages}`);

    console.log('\n🎉 v17b migration complete!');
  } catch (err) {
    console.error('❌ Migration failed:', err.message);
    process.exit(1);
  } finally {
    if (conn) await conn.end();
  }
})();
