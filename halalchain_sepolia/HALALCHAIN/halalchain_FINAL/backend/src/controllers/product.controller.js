"use strict";
const pool                             = require("../config/database");
const { issueCertificate }             = require("../services/certificate.service");
const { cleanupByCode }                = require("../services/fileCleanup.service");
const { AppError }                     = require("../middleware/error.middleware");

const TRANSITIONS = {
  start_review: { from: ["pending", "resubmitted"], to: "under_review" },
  approve:      { from: ["under_review"],           to: "active"       },
  reject:       { from: ["under_review"],           to: "rejected"     },
};

const LOG_ACTION_MAP = {
  start_review: "review_started",
  approve:      "product_approved",
  reject:       "product_rejected",
};

// POST /products
exports.create = async (req, res, next) => {
  const client = await pool.connect();
  try {
    const { name, brand, category, description, ingredients, manufacturer, country_code, validity_years } = req.body;
    const user_id = req.user.id;

    await client.query("BEGIN");

    const { rows: dup } = await client.query(
      `SELECT id FROM products
       WHERE LOWER(name) = LOWER($1) AND user_id = $2
         AND status NOT IN ('rejected', 'expired')`,
      [name, user_id]
    );
    if (dup.length) throw new AppError("You already have an active submission with this name.", 409);

    const { rows } = await client.query(
      `INSERT INTO products
         (name, brand, category, description, ingredients,
          manufacturer, country_code, user_id, status, validity_years)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'pending', $9)
       RETURNING *`,
      [name, brand, category, description || null, ingredients || null,
       manufacturer, country_code || "ID", user_id,
       [0, 2, 3, 4, 5].includes(parseInt(validity_years, 10)) ? parseInt(validity_years, 10) : 2]
    );
    const product = rows[0];

    await client.query(
      `INSERT INTO verification_logs (product_id, actor_id, action, new_status, ip_address)
       VALUES ($1, $2, 'product_submitted', 'pending', $3)`,
      [product.id, user_id, req.ip]
    );

    await client.query("COMMIT");
    res.status(201).json({ success: true, data: product });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    next(err);
  } finally {
    client.release();
  }
};

// GET /products
exports.list = async (req, res, next) => {
  try {
    const { status, search, page = 1, limit = 20 } = req.query;
    const offset = (parseInt(page, 10) - 1) * parseInt(limit, 10);
    const params = [];
    const where  = ["1=1"];

    if (req.user.role === "user") {
      params.push(req.user.id);
      where.push(`p.user_id = $${params.length}`);
    }
    if (status) {
      params.push(status);
      where.push(`p.status = $${params.length}`);
    }
    if (search) {
      params.push(`%${search}%`);
      where.push(
        `(p.name ILIKE $${params.length} OR p.brand ILIKE $${params.length}` +
        ` OR p.product_code ILIKE $${params.length})`
      );
    }

    const w = where.join(" AND ");
    const { rows: products } = await pool.query(
      `SELECT p.*, u.name AS user_name,
              c.version AS cert_version, c.expired_at, c.qr_path, c.pdf_path
       FROM products p
       JOIN users u ON p.user_id = u.id
       LEFT JOIN certifications c ON c.product_id = p.id AND c.is_active = TRUE
       WHERE ${w}
       ORDER BY p.submitted_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    );

    const { rows: cnt } = await pool.query(
      `SELECT COUNT(*) FROM products p WHERE ${w}`,
      params
    );
    const total = parseInt(cnt[0].count, 10);

    res.json({
      success: true,
      data: products,
      pagination: {
        page:  parseInt(page, 10),
        limit: parseInt(limit, 10),
        total,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (err) { next(err); }
};

// GET /products/:id
exports.getOne = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { rows } = await pool.query(
      `SELECT p.*, u.name AS user_name, rv.name AS reviewer_name,
              json_agg(
                json_build_object(
                  'id',         c.id,
                  'version',    c.version,
                  'issued_at',  c.issued_at,
                  'expired_at', c.expired_at,
                  'is_active',  c.is_active,
                  'qr_path',    c.qr_path,
                  'pdf_path',   c.pdf_path,
                  'cert_hash',  c.cert_hash
                ) ORDER BY c.version
              ) FILTER (WHERE c.id IS NOT NULL) AS certifications
       FROM products p
       JOIN  users u  ON p.user_id = u.id
       LEFT JOIN users rv ON p.reviewer_id = rv.id
       LEFT JOIN certifications c ON c.product_id = p.id
       WHERE p.id::text = $1 OR p.product_code = $1
       GROUP BY p.id, u.name, rv.name`,
      [id]
    );

    if (!rows.length) throw new AppError("Product not found.", 404);
    const product = rows[0];

    // Non-owners can only view active products
    if (req.user.role === "user" && product.user_id !== req.user.id) {
      if (product.status !== "active") {
        throw new AppError("Access denied.", 403);
      }
    }

    // Audit trail is only returned to the product owner or admin
    let logs = [];
    if (req.user.role === "admin" || product.user_id === req.user.id) {
      const { rows: logRows } = await pool.query(
        `SELECT vl.*, u.name AS actor_name, u.role AS actor_role
         FROM verification_logs vl
         LEFT JOIN users u ON vl.actor_id = u.id
         WHERE vl.product_id = $1::uuid
         ORDER BY vl.created_at DESC`,
        [product.id]
      );
      logs = logRows;
    }

    res.json({ success: true, data: { ...product, audit_trail: logs } });
  } catch (err) { next(err); }
};

// PATCH /products/:id/status
exports.updateStatus = async (req, res, next) => {
  const { id }            = req.params;
  const { action, notes } = req.body;

  const t = TRANSITIONS[action];
  if (!t) return next(new AppError("Invalid action.", 400));

  if (action === "approve") {
    return exports._approveProduct(id, req, res, next, req.body.validity_years);
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const { rows } = await client.query(
      "SELECT * FROM products WHERE id = $1::uuid FOR UPDATE", [id]
    );
    if (!rows.length) throw new AppError("Product not found.", 404);
    const product = rows[0];

    if (!t.from.includes(product.status)) {
      throw new AppError(`Cannot '${action}' a product with status '${product.status}'.`, 422);
    }

    if (action === "reject") {
      await client.query(
        `UPDATE products
           SET status         = $1,
               reviewer_id    = $2,
               rejection_note = $3,
               reviewed_at    = NOW(),
               updated_at     = NOW()
         WHERE id = $4::uuid`,
        [t.to, req.user.id, notes || null, id]
      );
    } else {
      await client.query(
        `UPDATE products
           SET status      = $1,
               reviewer_id = $2,
               reviewed_at = NOW(),
               updated_at  = NOW()
         WHERE id = $3::uuid`,
        [t.to, req.user.id, id]
      );
    }

    await client.query(
      `INSERT INTO verification_logs
         (product_id, actor_id, action, prev_status, new_status, notes, ip_address)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [id, req.user.id, LOG_ACTION_MAP[action], product.status, t.to, notes || null, req.ip]
    );

    await client.query("COMMIT");

    // Clean up cert files when product is rejected
    if (action === "reject") {
      cleanupByCode(product.product_code);
    }

    res.json({ success: true, message: `Product status updated to ${t.to}.` });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    next(err);
  } finally {
    client.release();
  }
};

exports._approveProduct = async (id, req, res, next, validityYears = null) => {
  let productRow = null;

  const client1 = await pool.connect();
  try {
    await client1.query("BEGIN");

    const { rows } = await client1.query(
      "SELECT * FROM products WHERE id = $1 FOR UPDATE", [id]
    );
    if (!rows.length) throw new AppError("Product not found.", 404);
    productRow = rows[0];

    if (productRow.status === "approving") {
      await client1.query(
        "UPDATE products SET status = 'under_review', updated_at = NOW() WHERE id = $1::uuid",
        [id]
      );
      productRow.status = "under_review";
    }

    if (productRow.status !== "under_review") {
      throw new AppError(
        `Cannot approve a product with status '${productRow.status}'.`, 422
      );
    }

    await client1.query(
      "UPDATE certifications SET is_active = FALSE WHERE product_id = $1::uuid AND is_active = TRUE", [id]
    );

    await client1.query(
      `UPDATE products
         SET status = 'approving', reviewer_id = $1, reviewed_at = NOW(), updated_at = NOW()
       WHERE id = $2::uuid`,
      [req.user.id, id]
    );

    await client1.query("COMMIT");
  } catch (err) {
    await client1.query("ROLLBACK").catch(() => {});
    client1.release();
    return next(err);
  }
  client1.release();

  let certResult;
  try {
    certResult = await issueCertificate(productRow, req.user.id, null, validityYears);
  } catch (certErr) {
    await pool.query(
      `UPDATE products
         SET status = 'under_review', reviewer_id = NULL, reviewed_at = NULL, updated_at = NOW()
       WHERE id = $1`,
      [id]
    ).catch(() => {});
    return next(new AppError(
      `Approval failed during certificate generation: ${certErr.message}`, 500
    ));
  }

  const client3 = await pool.connect();
  try {
    await client3.query("BEGIN");

    await client3.query(
      "UPDATE products SET status = 'active', rejection_note = NULL, updated_at = NOW() WHERE id = $1::uuid", [id]
    );

    await client3.query(
      `INSERT INTO verification_logs
         (product_id, certification_id, actor_id, action, prev_status, new_status, ip_address)
       VALUES ($1, $2, $3, 'product_approved', $4, 'active', $5)`,
      [id, certResult.cert.id, req.user.id, productRow.status, req.ip]
    );

    await client3.query("COMMIT");
  } catch (err) {
    await client3.query("ROLLBACK").catch(() => {});
    client3.release();
    process.stderr.write(
      `[Approve] Phase-3 DB commit failed for product ${id}: ${err.message}. ` +
      `Certificate ${certResult.cert.id} exists but product status may still be 'approving'.\n`
    );
    return next(err);
  }
  client3.release();

  res.json({
    success: true,
    message: "Product approved and certificate issued.",
    certResult,
  });
};

// POST /products/:id/renew
exports.renew = async (req, res, next) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const {
      renewal_note,
      name, brand, category, description,
      ingredients, manufacturer, country_code, validity_years,
    } = req.body;

    await client.query("BEGIN");

    const { rows } = await client.query(
      "SELECT * FROM products WHERE id = $1 FOR UPDATE", [id]
    );
    if (!rows.length) throw new AppError("Product not found.", 404);
    const product = rows[0];

    if (product.user_id !== req.user.id) throw new AppError("Access denied.", 403);
    if (product.status !== "expired") throw new AppError("Only expired products can be renewed.", 422);

    // Build update fields — only update if new values are provided
    const updatedName         = (name         || "").trim() || product.name;
    const updatedBrand        = (brand        || "").trim() || product.brand;
    const updatedCategory     = (category     || "").trim() || product.category;
    const updatedManufacturer = (manufacturer || "").trim() || product.manufacturer;
    const updatedDescription  = description  !== undefined ? description.trim()  : product.description;
    const updatedIngredients  = ingredients  !== undefined ? ingredients.trim()  : product.ingredients;
    const updatedCountryCode  = (country_code || "").trim().toUpperCase() || product.country_code;
    const updatedValidity     = validity_years ? parseInt(validity_years, 10) : product.validity_years;

    await client.query(
      `UPDATE products
          SET status = 'pending',
              name = $2, brand = $3, category = $4, manufacturer = $5,
              description = $6, ingredients = $7, country_code = $8,
              validity_years = $9, updated_at = NOW()
        WHERE id = $1::uuid`,
      [id, updatedName, updatedBrand, updatedCategory, updatedManufacturer,
       updatedDescription, updatedIngredients, updatedCountryCode, updatedValidity]
    );

    const logNote = renewal_note
      ? `Renewal request submitted. Note: ${renewal_note.trim()}`
      : "Renewal request submitted";

    await client.query(
      `INSERT INTO verification_logs
         (product_id, actor_id, action, prev_status, new_status, notes)
       VALUES ($1, $2, 'product_renewed', 'expired', 'pending', $3)`,
      [id, req.user.id, logNote]
    );

    await client.query("COMMIT");
    res.json({ success: true, message: "Renewal submitted. Awaiting admin review." });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    next(err);
  } finally {
    client.release();
  }
};

// POST /products/:id/resubmit
exports.resubmit = async (req, res, next) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const {
      change_log,
      name, brand, category, description,
      ingredients, manufacturer, country_code, validity_years,
    } = req.body;

    if (!change_log || change_log.trim().length < 20) {
      throw new AppError(
        "A change_log field is required (minimum 20 characters) describing the changes made.", 422
      );
    }

    await client.query("BEGIN");

    const { rows } = await client.query(
      "SELECT * FROM products WHERE id = $1 FOR UPDATE", [id]
    );
    if (!rows.length) throw new AppError("Product not found.", 404);
    const product = rows[0];

    if (product.user_id !== req.user.id) throw new AppError("Access denied.", 403);

    if (!["expired", "rejected"].includes(product.status)) {
      throw new AppError("Only expired or rejected products can be resubmitted.", 422);
    }

    if (product.status === "rejected" && !product.reviewed_at) {
      throw new AppError(
        "Cannot resubmit: no rejection record found. Contact support.", 422
      );
    }

    // Build dynamic UPDATE for editable product fields
    const setClauses = ["status = 'resubmitted'", "updated_at = NOW()"];
    const vals = [];

    const addField = (col, val) => {
      if (val !== undefined && val !== null && String(val).trim() !== "") {
        vals.push(typeof val === "string" ? val.trim() : val);
        setClauses.push(`${col} = $${vals.length}`);
      }
    };

    addField("name",         name);
    addField("brand",        brand);
    addField("category",     category);
    addField("manufacturer", manufacturer);
    addField("country_code", country_code);

    if (description !== undefined) {
      vals.push(description?.trim() || null);
      setClauses.push(`description = $${vals.length}`);
    }
    if (ingredients !== undefined) {
      vals.push(ingredients?.trim() || null);
      setClauses.push(`ingredients = $${vals.length}`);
    }

    const vy = parseInt(validity_years, 10);
    if (!isNaN(vy) && vy >= 1 && vy <= 5) {
      vals.push(vy);
      setClauses.push(`validity_years = $${vals.length}`);
    }

    vals.push(id);
    await client.query(
      `UPDATE products SET ${setClauses.join(", ")} WHERE id = $${vals.length}::uuid`,
      vals
    );

    await client.query(
      `INSERT INTO verification_logs
         (product_id, actor_id, action, prev_status, new_status, notes)
       VALUES ($1, $2, 'product_resubmitted', $3, 'resubmitted', $4)`,
      [id, req.user.id, product.status, change_log.trim()]
    );

    await client.query("COMMIT");
    res.json({ success: true, message: "Product resubmitted for review." });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    next(err);
  } finally {
    client.release();
  }
};

// POST /products/:id/documents
exports.uploadDocument = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, error: "No file uploaded." });
    }

    const { id } = req.params;
    const { rows } = await pool.query(
      "SELECT id, user_id, status FROM products WHERE id = $1::uuid", [id]
    );
    if (!rows.length) throw new AppError("Product not found.", 404);
    if (rows[0].user_id !== req.user.id && req.user.role !== "admin") {
      throw new AppError("Access denied.", 403);
    }

    try {
      await pool.query(
        `INSERT INTO product_documents (product_id, filename, web_path, uploaded_by, uploaded_at)
         VALUES ($1, $2, $3, $4, NOW())`,
        [id, req.file.filename, req.file.webPath, req.user.id]
      );
    } catch (dbErr) {
      process.stderr.write(`[UploadDocument] DB insert failed: ${dbErr.message}\n`);
    }

    res.status(201).json({
      success: true,
      data: {
        filename: req.file.filename,
        path:     req.file.webPath,
        size:     req.file.size,
        mimetype: req.file.mimetype,
      },
    });
  } catch (err) { next(err); }
};

// GET /products/browse
exports.browse = async (req, res, next) => {
  try {
    const { search, category, exclude_own, page = 1, limit = 12 } = req.query;
    const offset = (parseInt(page, 10) - 1) * parseInt(limit, 10);
    const params = [];
    const where  = ["p.status = 'active'"];

    if (search) {
      params.push(`%${search}%`);
      where.push(
        `(p.name ILIKE $${params.length} OR p.brand ILIKE $${params.length}` +
        ` OR p.product_code ILIKE $${params.length} OR p.manufacturer ILIKE $${params.length})`
      );
    }
    if (category) {
      params.push(category);
      where.push(`p.category = $${params.length}`);
    }
    if (exclude_own === "true" && req.user?.id) {
      params.push(req.user.id);
      where.push(`p.user_id <> $${params.length}`);
    }

    const w = where.join(" AND ");
    const { rows: products } = await pool.query(
      `SELECT p.id, p.name, p.brand, p.category, p.manufacturer, p.product_code,
              p.status, p.submitted_at, p.user_id,
              u.name AS user_name,
              c.version AS cert_version, c.expired_at, c.qr_path, c.pdf_path
       FROM products p
       JOIN  users u ON p.user_id = u.id
       LEFT JOIN certifications c ON c.product_id = p.id AND c.is_active = TRUE
       WHERE ${w}
       ORDER BY p.submitted_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, parseInt(limit, 10), offset]
    );

    const { rows: cnt } = await pool.query(
      `SELECT COUNT(*) FROM products p WHERE ${w}`, params
    );
    const total = parseInt(cnt[0].count, 10);

    res.json({
      success: true,
      data: products,
      pagination: {
        page:  parseInt(page, 10),
        limit: parseInt(limit, 10),
        total,
        pages: Math.ceil(total / parseInt(limit, 10)),
      },
    });
  } catch (err) { next(err); }
};

// GET /products/:id/approve-data  (admin only)
// Returns the product data needed by the frontend to compute the blockchain hash before MetaMask signs.
// Also pre-generates product_code if missing so the hash is deterministic.
exports.getApproveData = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { rows } = await pool.query(
      "SELECT * FROM products WHERE id = $1::uuid",
      [id]
    );
    if (!rows.length) throw new AppError("Product not found.", 404);
    const product = rows[0];

    if (product.status !== "under_review") {
      throw new AppError(
        `Product must be under_review to approve. Current status: ${product.status}`, 422
      );
    }

    // Pre-generate product_code if not yet assigned so frontend can compute the hash
    if (!product.product_code) {
      const { generateProductCode } = require("../services/certificate.service");
      const code = await generateProductCode(product.country_code || "ID");
      await pool.query(
        "UPDATE products SET product_code = $1, updated_at = NOW() WHERE id = $2::uuid",
        [code, id]
      );
      product.product_code = code;
    }

    res.json({
      success: true,
      data: {
        id:           product.id,
        productCode:  product.product_code,
        name:         product.name,
        manufacturer: product.manufacturer,
        brand:        product.brand,
        category:     product.category,
        countryCode:  product.country_code,
      },
    });
  } catch (err) { next(err); }
};

// POST /products/:id/approve-onchain  (admin only)
// Called after the frontend has already submitted the storeHash transaction via MetaMask.
// Finalizes the approval: sets product active, creates certification record, saves blockchain record.
exports.approveOnChain = async (req, res, next) => {
  const { id } = req.params;
  const {
    tx_hash,
    block_number,
    issued_at,
    expired_at,
    content_hash,
    notes,
    validity_seconds,
  } = req.body;

  const client1 = await pool.connect();
  let productRow;
  try {
    await client1.query("BEGIN");

    const { rows } = await client1.query(
      "SELECT * FROM products WHERE id = $1::uuid FOR UPDATE",
      [id]
    );
    if (!rows.length) throw new AppError("Product not found.", 404);
    productRow = rows[0];

    if (!["under_review", "approving"].includes(productRow.status)) {
      throw new AppError(
        `Cannot approve a product with status '${productRow.status}'.`, 422
      );
    }

    // Deactivate any previous active certifications
    await client1.query(
      "UPDATE certifications SET is_active = FALSE WHERE product_id = $1::uuid AND is_active = TRUE",
      [id]
    );

    await client1.query(
      `UPDATE products SET status = 'approving', reviewer_id = $1, reviewed_at = NOW(), updated_at = NOW() WHERE id = $2::uuid`,
      [req.user.id, id]
    );

    await client1.query("COMMIT");
  } catch (err) {
    await client1.query("ROLLBACK").catch(() => {});
    client1.release();
    return next(err);
  }
  client1.release();

  // Generate QR code
  const { generateProductCode } = require("../services/certificate.service");
  const QRCode    = require("qrcode");
  const fs        = require("fs");
  const path      = require("path");
  const crypto    = require("crypto");
  const { cleanupByCode } = require("../services/fileCleanup.service");

  const UPLOADS = path.join(process.cwd(), "uploads");
  const CERTS   = path.join(UPLOADS, "certificates");
  const QRS     = path.join(UPLOADS, "qrcodes");
  [UPLOADS, CERTS, QRS].forEach(d => { if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true }); });

  if (!productRow.product_code) {
    const code = await generateProductCode(productRow.country_code || "ID");
    await pool.query(
      "UPDATE products SET product_code = $1, updated_at = NOW() WHERE id = $2::uuid",
      [code, productRow.id]
    );
    productRow.product_code = code;
  }

  cleanupByCode(productRow.product_code);

  // Count previous certifications for version number
  const { rows: vRows } = await pool.query(
    "SELECT COUNT(*) AS cnt FROM certifications WHERE product_id = $1::uuid",
    [id]
  );
  const version = parseInt(vRows[0].cnt, 10) + 1;

  const signSecret = process.env.CERT_SIGN_SECRET;
  const sig = crypto
    .createHmac("sha256", signSecret)
    .update(JSON.stringify({ certHash: content_hash, productCode: productRow.product_code, productId: id, version }))
    .digest("hex");

  // Insert certification record
  const { rows: cRows } = await pool.query(
    `INSERT INTO certifications
       (product_id, product_code, version, issued_at, expired_at,
        issued_by, is_active, cert_hash, digital_sig)
     VALUES ($1,$2,$3,$4,$5,$6,TRUE,$7,$8)
     RETURNING *`,
    [id, productRow.product_code, version, new Date(issued_at), new Date(expired_at),
     req.user.id, content_hash, sig]
  );
  const cert = cRows[0];

  // Insert blockchain record
  await pool.query(
    `INSERT INTO blockchain_records
       (certification_id, product_code, hash_hex, txid, block_number,
        contract_address, network, gas_used)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [
      cert.id,
      productRow.product_code,
      content_hash,
      tx_hash,
      block_number,
      process.env.CONTRACT_ADDRESS || "unknown",
      process.env.BLOCKCHAIN_NETWORK || "sepolia",
      "0",
    ]
  );

  // Generate QR
  const baseUrl  = process.env.PUBLIC_URL || process.env.FRONTEND_URL || "http://localhost:5173";
  const qrUrl    = `${baseUrl}/verify/${productRow.product_code}`;
  const qrFile   = path.join(QRS, `qr_${productRow.product_code}.png`);
  await QRCode.toFile(qrFile, qrUrl, { width: 320, margin: 2 });
  const qrWebPath = `/uploads/qrcodes/qr_${productRow.product_code}.png`;

  await pool.query("UPDATE certifications SET qr_path = $1 WHERE id = $2", [qrWebPath, cert.id]);

  // Generate PDF — non-fatal if it fails, cert is already issued on-chain
  let pdfPath;
  try {
    const { _generatePDF } = require("../services/certificate.service");
    const bcRecord = { txid: tx_hash, block_number, network: process.env.BLOCKCHAIN_NETWORK || "sepolia" };
    if (typeof _generatePDF === "function") {
      pdfPath = await _generatePDF(productRow, cert, qrFile, bcRecord);
    }
  } catch (pdfErr) {
    process.stderr.write(`[approveOnChain] PDF generation failed (non-fatal): ${pdfErr.message}\n`);
  }

  if (pdfPath) {
    await pool.query("UPDATE certifications SET pdf_path = $1 WHERE id = $2", [pdfPath, cert.id]);
  }

  // Finalize product status
  const client3 = await pool.connect();
  try {
    await client3.query("BEGIN");
    await client3.query(
      "UPDATE products SET status = 'active', rejection_note = NULL, updated_at = NOW() WHERE id = $1::uuid",
      [id]
    );
    await client3.query(
      `INSERT INTO verification_logs
         (product_id, certification_id, actor_id, action, prev_status, new_status, notes, ip_address)
       VALUES ($1,$2,$3,'product_approved',$4,'active',$5,$6)`,
      [id, cert.id, req.user.id, productRow.status, notes || null, req.ip]
    );
    await client3.query("COMMIT");
  } catch (err) {
    await client3.query("ROLLBACK").catch(() => {});
    client3.release();
    return next(err);
  }
  client3.release();

  res.json({
    success: true,
    message: "Product approved. Certificate issued and blockchain transaction recorded.",
    data: {
      certId:      cert.id,
      productCode: productRow.product_code,
      txHash:      tx_hash,
      blockNumber: block_number,
      issuedAt:    issued_at,
      expiredAt:   expired_at,
      pdfPath:     pdfPath || null,
      qrPath:      qrWebPath,
    },
  });
};

// DELETE /products/:id  (admin only)
exports.deleteProduct = async (req, res, next) => {
  const { id } = req.params;
  const { note } = req.body;

  if (!note || !note.trim()) {
    return next(new AppError("A note is required when deleting a product.", 400));
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const { rows } = await client.query(
      "SELECT id, status, name, product_code FROM products WHERE id = $1::uuid FOR UPDATE", [id]
    );
    if (!rows.length) throw new AppError("Product not found.", 404);

    await client.query(
      "UPDATE certifications SET is_active = FALSE WHERE product_id = $1::uuid",
      [id]
    );

    await client.query(
      `INSERT INTO verification_logs
         (product_id, actor_id, action, prev_status, new_status, notes, ip_address)
       VALUES ($1, $2, 'product_rejected', $3, 'rejected', $4, $5)`,
      [id, req.user.id, rows[0].status, `[DELETED] ${note.trim()}`, req.ip]
    );

    await client.query(
      `UPDATE verification_logs SET certification_id = NULL
        WHERE certification_id IN (SELECT id FROM certifications WHERE product_id = $1::uuid)`,
      [id]
    );
    await client.query(
      "UPDATE verification_logs SET product_id = NULL WHERE product_id = $1::uuid",
      [id]
    );
    await client.query("DELETE FROM products WHERE id = $1::uuid", [id]);

    await client.query("COMMIT");

    // Clean up cert PDF and QR from disk after product is deleted
    cleanupByCode(rows[0].product_code);

    res.json({ success: true, message: "Product deleted." });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    next(err);
  } finally {
    client.release();
  }
};
