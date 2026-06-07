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
    console.log('✅ Connected\n');

    // 1) Add is_available to users
    console.log('📋 Step 1: Adding is_available to users...');
    try {
      await conn.query(`ALTER TABLE users ADD COLUMN is_available BOOLEAN DEFAULT TRUE`);
      console.log('   ✓ Added');
    } catch (e) {
      if (e.code === 'ER_DUP_FIELDNAME') console.log('   ⊙ Already exists');
      else throw e;
    }

    // 2) Expand status ENUM
    console.log('\n📋 Step 2: Expanding crime_reports status enum...');
    await conn.query(`
      ALTER TABLE crime_reports 
      MODIFY COLUMN status ENUM(
        'open', 'dispatched', 'in_progress', 
        'pending_review', 'pending_officer_confirmation',
        'resolved', 'closed', 'disputed'
      ) DEFAULT 'open'
    `);
    console.log('   ✓ Done');

    // 3) Create commander_assignments
    console.log('\n📋 Step 3: Creating commander_assignments table...');
    await conn.query(`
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
      ) ENGINE=InnoDB
    `);
    console.log('   ✓ Done');

    // 4) Insert sample commanders
    console.log('\n📋 Step 4: Creating sample commanders...');
    const commanders = [
      { sid: 'CMD-001', name: 'Captain Cumar Cabdi', email: 'cumar@spf.gov.so', district: 'Hodan', phone: '+252612345601' },
      { sid: 'CMD-002', name: 'Captain Maxamed Cali', email: 'maxamed.cmd@spf.gov.so', district: 'Hodan', phone: '+252612345602' },
      { sid: 'CMD-003', name: 'Captain Faadumo Xasan', email: 'faadumo.cmd@spf.gov.so', district: 'Wadajir', phone: '+252612345603' },
    ];
    const hash = '$2b$10$fAXK69LDmUYQDcnusSWR2.g0LZQDenN/OqsPFdPO0JoZW5ViQVmR6'; // Password123!
    for (const cmd of commanders) {
      const [d] = await conn.query(`SELECT id FROM districts WHERE name = ? LIMIT 1`, [cmd.district]);
      if (d.length === 0) {
        console.log(`   ⚠ District ${cmd.district} not found, skipping ${cmd.name}`);
        continue;
      }
      try {
        await conn.query(
          `INSERT INTO users (service_id, full_name, email, password, role, rank, district_id, phone, is_active, is_available)
           VALUES (?, ?, ?, ?, 'commander', 'Captain', ?, ?, TRUE, TRUE)`,
          [cmd.sid, cmd.name, cmd.email, hash, d[0].id, cmd.phone]
        );
        console.log(`   ✓ Created ${cmd.name} (${cmd.district})`);
      } catch (e) {
        if (e.code === 'ER_DUP_ENTRY') console.log(`   ⊙ ${cmd.name} already exists`);
        else throw e;
      }
    }

    // Summary
    const [counts] = await conn.query(
      `SELECT role, COUNT(*) as count FROM users GROUP BY role ORDER BY 
       FIELD(role, 'super_admin', 'admin', 'commander', 'officer')`
    );
    console.log('\n📊 User counts:');
    counts.forEach(r => console.log(`   ${r.role}: ${r.count}`));

    console.log('\n🎉 v17c migration complete!');
    console.log('\n👤 Test commanders:');
    console.log('   cumar@spf.gov.so / Password123!  (Hodan)');
    console.log('   maxamed.cmd@spf.gov.so / Password123!  (Hodan)');
    console.log('   faadumo.cmd@spf.gov.so / Password123!  (Wadajir)');
  } catch (err) {
    console.error('❌ Migration failed:', err.message);
    process.exit(1);
  } finally {
    if (conn) await conn.end();
  }
})();
