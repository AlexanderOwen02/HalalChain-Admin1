"use strict";
/**
 * fileCleanup.service.js
 * ─────────────────────────────────────────────────────────
 * Deletes certificate PDF (all versions) and QR code PNG
 * from disk whenever a product no longer needs them.
 *
 * Naming convention (mirrors certificate.service.js):
 *   PDF : uploads/certificates/cert_{productCode}_v{N}.pdf
 *   QR  : uploads/qrcodes/qr_{productCode}.png
 *
 * Triggered from:
 *   • reject         — product.controller.js  (updateStatus → reject)
 *   • delete         — product.controller.js  (deleteProduct)
 *   • resubmit/renew — certificate.service.js (before new cert is issued)
 *   • expire         — scheduler.service.js   (after expire_old_certifications)
 */

const fs   = require("fs");
const path = require("path");
const pool = require("../config/database");

const UPLOADS = path.join(process.cwd(), "uploads");
const CERTS   = path.join(UPLOADS, "certificates");
const QRS     = path.join(UPLOADS, "qrcodes");

/** Delete a single file silently (no-op if it doesn't exist). */
function removeFile(filepath) {
  try {
    if (fs.existsSync(filepath)) {
      fs.unlinkSync(filepath);
    }
  } catch (err) {
    // Non-fatal — log and continue
    console.warn(`[fileCleanup] Could not delete ${filepath}: ${err.message}`);
  }
}

/**
 * Delete all cert PDFs and the QR code for a given productCode.
 * Scans the certificates folder for any file matching
 * cert_{productCode}_v*.pdf so orphaned versions are also removed.
 *
 * @param {string} productCode  e.g. "HL-2026-000008"
 */
function cleanupByCode(productCode) {
  if (!productCode) return;

  // Remove QR (single file, deterministic name)
  removeFile(path.join(QRS, `qr_${productCode}.png`));

  // Remove ALL versioned PDFs for this product
  try {
    const allFiles = fs.readdirSync(CERTS);
    const prefix   = `cert_${productCode}_v`;
    allFiles
      .filter(f => f.startsWith(prefix) && f.endsWith(".pdf"))
      .forEach(f => removeFile(path.join(CERTS, f)));
  } catch (err) {
    console.warn(`[fileCleanup] Could not scan certificates dir: ${err.message}`);
  }
}

/**
 * Look up a product's code from DB then clean up its files.
 * Use when you only have a product UUID.
 *
 * @param {string} productId  UUID
 */
async function cleanupById(productId) {
  if (!productId) return;
  try {
    const { rows } = await pool.query(
      "SELECT product_code FROM products WHERE id = $1::uuid",
      [productId]
    );
    if (rows.length && rows[0].product_code) {
      cleanupByCode(rows[0].product_code);
    }
  } catch (err) {
    console.warn(`[fileCleanup] DB lookup failed for ${productId}: ${err.message}`);
  }
}

/**
 * Clean up files for every product that just transitioned to 'expired'.
 * Called by the scheduler immediately before running expire_old_certifications()
 * so we can still resolve product_codes before the certs are deactivated.
 *
 * Returns the number of products cleaned.
 *
 * @returns {Promise<number>}
 */
async function cleanupExpired() {
  try {
    // Products whose active cert has already passed expired_at
    const { rows } = await pool.query(`
      SELECT DISTINCT p.product_code
      FROM   products     p
      JOIN   certifications c ON c.product_id = p.id
      WHERE  c.expired_at < NOW()
        AND  c.is_active   = TRUE
        AND  p.status      = 'active'
        AND  p.product_code IS NOT NULL
    `);

    rows.forEach(r => cleanupByCode(r.product_code));
    return rows.length;
  } catch (err) {
    console.warn(`[fileCleanup] cleanupExpired error: ${err.message}`);
    return 0;
  }
}

module.exports = { cleanupByCode, cleanupById, cleanupExpired };