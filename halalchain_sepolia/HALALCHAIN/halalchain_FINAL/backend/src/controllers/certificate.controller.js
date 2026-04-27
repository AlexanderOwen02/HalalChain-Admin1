"use strict";
const path         = require("path");
const fs           = require("fs");
const pool         = require("../config/database");
const blockchain   = require("../services/blockchain.service");
const { AppError } = require("../middleware/error.middleware");

// GET /certificates/:productCode
exports.getCertificate = async (req, res, next) => {
  try {
    const { productCode } = req.params;
    const { rows } = await pool.query(
      `SELECT c.*, p.name AS product_name, p.brand, p.category,
              p.manufacturer, p.country_code,
              br.txid, br.block_number, br.network, br.hash_hex,
              br.stored_at AS bc_stored_at
       FROM certifications c
       JOIN products p ON p.id = c.product_id
       LEFT JOIN blockchain_records br ON br.certification_id = c.id
       WHERE c.product_code = $1 AND c.is_active = TRUE`,
      [productCode]
    );
    if (!rows.length) throw new AppError("Certificate not found.", 404);
    res.json({ success: true, data: rows[0] });
  } catch (err) { next(err); }
};

// GET /certificates/:productCode/all
exports.getHistory = async (req, res, next) => {
  try {
    const { productCode } = req.params;
    const { rows } = await pool.query(
      `SELECT c.id, c.version, c.issued_at, c.expired_at, c.is_active,
              br.txid, br.block_number, br.network
       FROM certifications c
       LEFT JOIN blockchain_records br ON br.certification_id = c.id
       WHERE c.product_code = $1 ORDER BY c.version ASC`,
      [productCode]
    );
    res.json({ success: true, data: rows });
  } catch (err) { next(err); }
};

// GET /certificates/:productCode/pdf
exports.downloadPDF = async (req, res, next) => {
  try {
    const { productCode } = req.params;

    // Sanitize productCode to prevent path traversal
    if (!/^[A-Z0-9_-]+$/i.test(productCode)) {
      throw new AppError("Invalid product code.", 400);
    }

    const { rows } = await pool.query(
      "SELECT pdf_path FROM certifications WHERE product_code = $1 AND is_active = TRUE",
      [productCode]
    );
    if (!rows.length || !rows[0].pdf_path) throw new AppError("PDF not found.", 404);

    // Guard against path traversal in stored pdf_path
    const uploadsBase = path.join(process.cwd(), "uploads");
    const filePath    = path.join(process.cwd(), rows[0].pdf_path);
    if (!filePath.startsWith(uploadsBase + path.sep)) {
      throw new AppError("Invalid file path.", 400);
    }

    if (!fs.existsSync(filePath)) throw new AppError("PDF file missing on disk.", 404);
    res.download(filePath, `halal_cert_${productCode}.pdf`);
  } catch (err) { next(err); }
};

// GET /certificates/:productCode/blockchain-verify
// FIX: Graceful fallback — never crashes if blockchain is down
exports.verifyOnBlockchain = async (req, res, next) => {
  try {
    const { productCode } = req.params;

    if (!/^[A-Z0-9_-]+$/i.test(productCode)) {
      throw new AppError("Invalid product code.", 400);
    }

    // FIX: Fail fast if explicitly offline
    if (process.env.BLOCKCHAIN_OFFLINE === "true") {
      return res.json({
        success: true,
        data: {
          result:    "BLOCKCHAIN_UNAVAILABLE",
          message:   "Blockchain is offline. Verification skipped.",
          localHash: null,
          onChain:   false,
        },
      });
    }

    const { rows } = await pool.query(
      `SELECT c.issued_at, c.expired_at, p.manufacturer
       FROM certifications c
       JOIN products p ON p.id = c.product_id
       WHERE c.product_code = $1 AND c.is_active = TRUE`,
      [productCode]
    );
    if (!rows.length) throw new AppError("Certificate not found.", 404);

    const { manufacturer, issued_at, expired_at } = rows[0];

    // FIX: Wrap blockchain call — never propagate network errors as 500
    let result;
    try {
      result = await blockchain.verifyHash(
        productCode, manufacturer,
        new Date(issued_at).toISOString(),
        new Date(expired_at).toISOString()
      );
    } catch (bcErr) {
      process.stderr.write(`[CertController] blockchain.verifyHash failed: ${bcErr.message}\n`);
      result = {
        result:    "BLOCKCHAIN_UNAVAILABLE",
        message:   "Blockchain node unreachable. Try again later.",
        localHash: null,
        onChain:   false,
      };
    }

    res.json({ success: true, data: result });
  } catch (err) { next(err); }
};