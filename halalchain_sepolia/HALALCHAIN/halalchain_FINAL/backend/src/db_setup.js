"use strict";
const fs   = require("fs");
const path = require("path");
const pool = require("./config/database");

// Pre-computed bcrypt hashes (cost 12)
// Admin@123  -> $2b$12$G5sfNmpEI.aaDc12PHMgLOLrUZpxRcGGwTjg9eEI0AAvLewoRg5gC
// User@123   -> $2a$12$TIxcMLshgPfllNlEzff7fOnYR43OH3VohYnz3M/V.PHfaD/uFgHTW
const ADMIN_HASH = "$2b$12$G5sfNmpEI.aaDc12PHMgLOLrUZpxRcGGwTjg9eEI0AAvLewoRg5gC";
const USER_HASH  = "$2a$12$TIxcMLshgPfllNlEzff7fOnYR43OH3VohYnz3M/V.PHfaD/uFgHTW";

async function runSchema() {
  process.stdout.write("[DB] Running schema SQL...\n");
  const sql = fs.readFileSync(path.join(__dirname, "../init.sql"), "utf8");
  await pool.query(sql);
  process.stdout.write("[DB] Schema ready.\n");
}

async function seedDemoAccounts() {
  process.stdout.write("[DB] Seeding demo accounts...\n");

  const { rows: adminRows } = await pool.query(
    `INSERT INTO users (name, email, password_hash, role, organization)
     VALUES ('Administrator', 'admin@halalchain.dev', $1, 'admin', 'HalalChain System')
     ON CONFLICT (email) DO UPDATE
       SET password_hash = EXCLUDED.password_hash,
           is_active     = TRUE,
           name          = EXCLUDED.name,
           updated_at    = NOW()
     RETURNING id`,
    [ADMIN_HASH]
  );
  process.stdout.write(`[DB] Admin ready: ${adminRows[0].id}\n`);

  const { rows: userRows } = await pool.query(
    `INSERT INTO users (name, email, password_hash, role, organization)
     VALUES ('Demo Submitter', 'user@halalchain.dev', $1, 'user', 'Demo Food Co.')
     ON CONFLICT (email) DO UPDATE
       SET password_hash = EXCLUDED.password_hash,
           is_active     = TRUE,
           name          = EXCLUDED.name,
           updated_at    = NOW()
     RETURNING id`,
    [USER_HASH]
  );
  process.stdout.write(`[DB] Demo user ready: ${userRows[0].id}\n`);

  // Clean up any old dummy products from previous versions
  await pool.query(`
    DELETE FROM products
    WHERE id::text IN (
      '10000000-0000-4000-8000-000000000011',
      '10000000-0000-4000-8000-000000000012',
      '00000000-0000-0000-0000-000000000101',
      '00000000-0000-0000-0000-000000000102'
    )
  `).catch(() => {});

  process.stdout.write("[DB] Demo accounts ready.\n");
}

async function initializeDatabase() {
  try {
    await runSchema();
    await seedDemoAccounts();
    process.stdout.write("[DB] Database initialization complete.\n");
  } catch (err) {
    process.stderr.write(`[DB] Initialization error: ${err.message}\n`);
    throw err;
  }
}

module.exports = { initializeDatabase };
