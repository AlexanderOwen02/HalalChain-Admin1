/**
 * cleanup-orphans.js
 * Jalankan SEKALI dari folder backend:
 *   node cleanup-orphans.js
 *
 * Hapus semua PDF dan QR yang:
 * 1. Tidak punya record di DB (orphan total)
 * 2. Versi lama — product masih ada tapi ada cert versi lebih baru
 * 3. Product sudah dihapus / status bukan active
 */

"use strict";
require("dotenv").config();

const fs   = require("fs");
const path = require("path");
const { Pool } = require("pg");

const pool = new Pool({
  host:     process.env.DB_HOST,
  port:     process.env.DB_PORT,
  database: process.env.DB_NAME,
  user:     process.env.DB_USER,
  password: process.env.DB_PASSWORD,
});

const UPLOADS = path.join(__dirname, "uploads");
const CERTS   = path.join(UPLOADS, "certificates");
const QRS     = path.join(UPLOADS, "qrcodes");

function remove(filepath) {
  try {
    fs.unlinkSync(filepath);
    console.log(`  ✓ deleted: ${path.basename(filepath)}`);
  } catch (e) {
    console.warn(`  ✗ failed:  ${path.basename(filepath)} — ${e.message}`);
  }
}

async function run() {
  console.log("=== HalalChain Orphan File Cleanup ===\n");

  // Fetch all valid (active) cert records from DB
  const { rows: activeCerts } = await pool.query(`
    SELECT c.pdf_path, c.qr_path, c.product_code, c.version, c.is_active
    FROM certifications c
    JOIN products p ON p.id = c.product_id
    WHERE p.status = 'active' AND c.is_active = TRUE
  `);

  // Build set of filenames that should EXIST
  const validPDFs = new Set(activeCerts.map(r => path.basename(r.pdf_path || "")));
  const validQRs  = new Set(activeCerts.map(r => path.basename(r.qr_path  || "")));

  let deletedCount = 0;

  // --- Clean certificates folder ---
  console.log("Scanning uploads/certificates/...");
  const pdfFiles = fs.existsSync(CERTS) ? fs.readdirSync(CERTS) : [];
  for (const f of pdfFiles) {
    if (!f.endsWith(".pdf")) continue;
    if (!validPDFs.has(f)) {
      remove(path.join(CERTS, f));
      deletedCount++;
    }
  }

  // --- Clean qrcodes folder ---
  console.log("\nScanning uploads/qrcodes/...");
  const qrFiles = fs.existsSync(QRS) ? fs.readdirSync(QRS) : [];
  for (const f of qrFiles) {
    if (!f.endsWith(".png")) continue;
    if (!validQRs.has(f)) {
      remove(path.join(QRS, f));
      deletedCount++;
    }
  }

  console.log(`\n=== Done. ${deletedCount} orphan file(s) deleted. ===`);
  await pool.end();
}

run().catch(err => {
  console.error("Error:", err.message);
  process.exit(1);
});