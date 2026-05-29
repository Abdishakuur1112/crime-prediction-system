/**
 * Database seed script
 * Run with: npm run seed
 *
 * 1. Reads SQL files (schema + sample data)
 * 2. Executes them via the mysql2 connection
 * 3. Updates all user passwords with proper bcrypt hashes
 */

const fs = require('fs');
const path = require('path');
const bcrypt = require('bcrypt');
const mysql = require('mysql2/promise');
require('dotenv').config();

const SEED_PASSWORD = process.env.SEED_PASSWORD || 'Password123!';

const runSqlFile = async (connection, filePath) => {
  let sql = fs.readFileSync(filePath, 'utf-8');

  // Strip all SQL comment lines (lines starting with --)
  sql = sql
    .split('\n')
    .filter(line => !line.trim().startsWith('--'))
    .join('\n');

  // Split on semicolons at end of statements
  const statements = sql
    .split(';')
    .map(s => s.trim())
    .filter(s => s.length > 0);

  for (const statement of statements) {
    const upper = statement.toUpperCase().trim();
    if (upper.startsWith('USE ') ||
        upper.startsWith('DROP ') ||
        upper.startsWith('CREATE ') ||
        upper.startsWith('INSERT ') ||
        upper.startsWith('ALTER ') ||
        upper.startsWith('TRUNCATE ') ||
        upper.startsWith('DELETE ') ||
        upper.startsWith('UPDATE ')) {
      try {
        await connection.query(statement);
      } catch (err) {
        console.error(`SQL Error in: ${statement.substring(0, 100)}...`);
        throw err;
      }
    }
  }
};

const seed = async () => {
  console.log('🌱 Starting database seed...\n');

  // Connect WITHOUT a specific database (so we can CREATE DATABASE)
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    multipleStatements: true
  });

  try {
    // 1. Run schema
    console.log('📋 Running schema (01_schema.sql)...');
    await runSqlFile(connection, path.join(__dirname, '../sql/01_schema.sql'));
    console.log('   ✅ Schema created\n');

    // 2. Run sample data
    console.log('📊 Running sample data (02_sample_data.sql)...');
    await runSqlFile(connection, path.join(__dirname, '../sql/02_sample_data.sql'));
    console.log('   ✅ Sample data inserted\n');

    // 3. Update all user passwords with real bcrypt hash
    console.log('🔐 Hashing user passwords...');
    const hash = await bcrypt.hash(SEED_PASSWORD, 10);
    const dbName = process.env.DB_NAME || 'crime_prediction_db';
    const [result] = await connection.query(
      `UPDATE \`${dbName}\`.users SET password = ?`,
      [hash]
    );
    console.log(`   ✅ ${result.affectedRows} passwords hashed (password: "${SEED_PASSWORD}")\n`);

    // 4. Print summary
    const [users] = await connection.query(`SELECT COUNT(*) as count FROM \`${dbName}\`.users`);
    const [reports] = await connection.query(`SELECT COUNT(*) as count FROM \`${dbName}\`.crime_reports`);
    const [districts] = await connection.query(`SELECT COUNT(*) as count FROM \`${dbName}\`.districts`);
    const [predictions] = await connection.query(`SELECT COUNT(*) as count FROM \`${dbName}\`.predictions`);

    console.log('═══════════════════════════════════════════════');
    console.log('✅ Database seeded successfully!');
    console.log('═══════════════════════════════════════════════');
    console.log(`👥 Users:       ${users[0].count}`);
    console.log(`📋 Reports:     ${reports[0].count}`);
    console.log(`🏙️  Districts:   ${districts[0].count}`);
    console.log(`🤖 Predictions: ${predictions[0].count}`);
    console.log('═══════════════════════════════════════════════');
    console.log('\n📌 Test accounts (all use password: "' + SEED_PASSWORD + '"):');
    console.log('   👤 Admin:   admin@spf.gov.so');
    console.log('   👮 Officer: bashiir@spf.gov.so');
    console.log('═══════════════════════════════════════════════\n');
  } catch (error) {
    console.error('❌ Seed failed:', error.message);
    throw error;
  } finally {
    await connection.end();
  }
};

seed().catch(err => {
  console.error(err);
  process.exit(1);
});
