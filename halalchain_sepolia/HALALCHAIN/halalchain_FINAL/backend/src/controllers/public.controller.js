// src/controllers/public.controller.js — unauthenticated endpoints
"use strict";
const pool       = require("../config/database");
const blockchain = require("../services/blockchain.service");

// GET /public/verify/:productCode
exports.verify = async (req, res, next) => {
  try {
    const productCode = (req.params.productCode || "").trim().toUpperCase();
    if (!productCode) {
      return res.status(400).json({ success: false, error: "Product code required." });
    }

    const { rows } = await pool.query(
      `SELECT
         p.id, p.name, p.brand, p.category, p.manufacturer, p.country_code,
         p.product_code, p.status AS product_status,
         c.id AS cert_id, c.version, c.issued_at, c.expired_at,
         c.is_active, c.cert_hash, c.pdf_path, c.qr_path,
         br.txid, br.block_number, br.network, br.hash_hex
       FROM products p
       LEFT JOIN certifications c
         ON c.product_id = p.id AND c.is_active = TRUE
       LEFT JOIN blockchain_records br
         ON br.certification_id = c.id
       WHERE p.product_code = $1`,
      [productCode]
    );

    if (!rows.length) {
      return res.status(404).json({
        success: false,
        verificationResult: "NOT_FOUND",
        error: "No product found with this code.",
      });
    }

    const r   = rows[0];
    const now = new Date();
    const isExpired = r.expired_at && new Date(r.expired_at) < now;

    // Blockchain integrity check — only for active products with a cert
    let bcResult = null;
    if (r.product_status === "active" && r.cert_hash && r.issued_at && r.expired_at) {
      try {
        bcResult = await blockchain.verifyHash(
          r.product_code, r.manufacturer,
          new Date(r.issued_at).toISOString(),
          new Date(r.expired_at).toISOString()
        );
      } catch (bcErr) {
        process.stderr.write(`[PublicVerify] blockchain error: ${bcErr.message}\n`);
        bcResult = { result: "BLOCKCHAIN_UNAVAILABLE", localHash: null, onChain: false };
      }
    }

    // Overall verdict
    const overallResult = (() => {
      const s = r.product_status;
      if (s === "pending")      return "PENDING";
      if (s === "under_review") return "UNDER_REVIEW";
      if (s === "rejected")     return "REJECTED";
      if (s === "expired" || isExpired) return "EXPIRED";
      if (s === "active") {
        if (bcResult?.result === "TAMPERED") return "TAMPERED";
        return bcResult?.result || "VALID";
      }
      return s.toUpperCase();
    })();

    // Log scan — best-effort, non-blocking
    pool.query(
      `INSERT INTO verification_logs
         (product_id, certification_id, action, ip_address)
       VALUES ($1,$2,'qr_scanned',$3)`,
      [r.id, r.cert_id || null, req.ip]
    ).catch(() => {});

    const backendUrl = process.env.BACKEND_URL ||
      `http://localhost:${process.env.PORT || 5000}`;

    res.json({
      success: true,
      verificationResult: overallResult,
      product: {
        productCode:  r.product_code,
        name:         r.name,
        brand:        r.brand,
        category:     r.category,
        manufacturer: r.manufacturer,
        countryCode:  r.country_code,
        status:       r.product_status,
      },
      certification: r.cert_id ? {
        version:        r.version,
        issuedAt:       r.issued_at,
        expiredAt:      r.expired_at,
        isExpired,
        certHash:       r.cert_hash,
        certificateUrl: r.pdf_path ? `${backendUrl}${r.pdf_path}` : null,
        qrCodeUrl:      r.qr_path  ? `${backendUrl}${r.qr_path}`  : null,
      } : null,
      blockchain: bcResult ? {
        ...bcResult,
        ...(r.txid ? {
          txid:        r.txid,
          blockNumber: r.block_number,
          network:     r.network,
          hashHex:     r.hash_hex,
        } : {}),
      } : null,
      disclaimer: "NOT an official certificate from BPJPH. Academic use only.",
      verifiedAt: now.toISOString(),
    });
  } catch (err) { next(err); }
};

// GET /public/products/:productCode/history
exports.history = async (req, res, next) => {
  try {
    const productCode = (req.params.productCode || "").trim().toUpperCase();
    const { rows } = await pool.query(
      `SELECT c.version, c.issued_at, c.expired_at, c.is_active, c.pdf_path,
              br.txid, br.block_number, br.network
       FROM certifications c
       JOIN products p ON p.id = c.product_id
       LEFT JOIN blockchain_records br ON br.certification_id = c.id
       WHERE p.product_code = $1
       ORDER BY c.version ASC`,
      [productCode]
    );
    res.json({ success: true, data: rows });
  } catch (err) { next(err); }
};
