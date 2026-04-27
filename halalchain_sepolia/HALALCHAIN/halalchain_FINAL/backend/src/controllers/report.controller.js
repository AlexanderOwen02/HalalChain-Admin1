"use strict";
const pool         = require("../config/database");
const { AppError } = require("../middleware/error.middleware");

const VALID_ACTIONS = ["approved", "rejected"];

// POST /reports
exports.create = async (req, res, next) => {
  try {
    const { product_id, message } = req.body;
    const user_id = req.user.id;

    if (!message || message.trim().length < 10) {
      throw new AppError("Message must be at least 10 characters.", 422);
    }

    const { rows: pRows } = await pool.query(
      "SELECT id, name, status, user_id FROM products WHERE id = $1",
      [product_id]
    );
    if (!pRows.length) throw new AppError("Product not found.", 404);
    if (pRows[0].status !== "active") {
      throw new AppError("Reports can only be submitted for active products.", 422);
    }

    // Users cannot report their own products
    if (pRows[0].user_id === user_id) {
      throw new AppError("You cannot report your own product.", 403);
    }

    const { rows: existing } = await pool.query(
      "SELECT id FROM reports WHERE product_id = $1 AND user_id = $2 AND status = 'pending'",
      [product_id, user_id]
    );
    if (existing.length) {
      throw new AppError("You already have a pending report for this product.", 409);
    }

    const { rows } = await pool.query(
      `INSERT INTO reports (product_id, user_id, message)
       VALUES ($1, $2, $3) RETURNING *`,
      [product_id, user_id, message.trim()]
    );
    res.status(201).json({ success: true, data: rows[0] });
  } catch (err) { next(err); }
};

// GET /reports
exports.list = async (req, res, next) => {
  try {
    const rawPage  = parseInt(req.query.page,  10);
    const rawLimit = parseInt(req.query.limit, 10);
    const page     = Number.isFinite(rawPage)  && rawPage  > 0 ? rawPage  : 1;
    const limit    = Number.isFinite(rawLimit) && rawLimit > 0 && rawLimit <= 100 ? rawLimit : 20;
    const offset   = (page - 1) * limit;

    const { status } = req.query;
    const VALID_STATUSES = ["pending", "approved", "rejected"];
    const params = [];
    const where  = ["1=1"];

    if (req.user.role === "user") {
      params.push(req.user.id);
      where.push(`r.user_id = $${params.length}`);
    }
    if (status && VALID_STATUSES.includes(status)) {
      params.push(status);
      where.push(`r.status = $${params.length}`);
    }

    const w = where.join(" AND ");

    const { rows } = await pool.query(
      `SELECT
         r.*,
         p.name        AS product_name,
         p.brand       AS product_brand,
         p.product_code,
         u.name        AS user_name,
         u.email       AS user_email,
         adm.name      AS reviewed_by_name
       FROM reports r
       JOIN products p ON r.product_id = p.id
       JOIN users    u ON r.user_id = u.id
       LEFT JOIN users adm ON r.reviewed_by = adm.id
       WHERE ${w}
       ORDER BY r.created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    );

    const { rows: cnt } = await pool.query(
      `SELECT COUNT(*) FROM reports r WHERE ${w}`, params
    );
    const total = parseInt(cnt[0].count, 10);

    res.json({
      success: true,
      data: rows,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (err) { next(err); }
};

// GET /reports/:id
exports.getOne = async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT r.*,
              p.name AS product_name, p.brand AS product_brand, p.product_code,
              u.name AS user_name, u.email AS user_email,
              adm.name AS reviewed_by_name
       FROM reports r
       JOIN products p ON r.product_id = p.id
       JOIN users    u ON r.user_id = u.id
       LEFT JOIN users adm ON r.reviewed_by = adm.id
       WHERE r.id = $1`,
      [req.params.id]
    );
    if (!rows.length) throw new AppError("Report not found.", 404);

    const report = rows[0];
    if (req.user.role === "user" && report.user_id !== req.user.id) {
      throw new AppError("Access denied.", 403);
    }
    res.json({ success: true, data: report });
  } catch (err) { next(err); }
};

// PATCH /reports/:id/action  (admin only)
exports.action = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, admin_note } = req.body;

    if (!VALID_ACTIONS.includes(status)) {
      throw new AppError(`Invalid action. Allowed: ${VALID_ACTIONS.join(", ")}.`, 400);
    }
    if (!admin_note?.trim()) {
      throw new AppError("Admin note is required.", 422);
    }

    const { rows: existing } = await pool.query(
      "SELECT id, status, product_id FROM reports WHERE id = $1", [id]
    );
    if (!existing.length) throw new AppError("Report not found.", 404);
    if (existing[0].status !== "pending") {
      throw new AppError("Only pending reports can be actioned.", 422);
    }

    const client = await pool.connect();
    let reportRow;
    try {
      await client.query("BEGIN");

      const { rows } = await client.query(
        `UPDATE reports
           SET status      = $1,
               admin_note  = $2,
               reviewed_by = $3,
               reviewed_at = NOW(),
               updated_at  = NOW()
         WHERE id = $4 RETURNING *`,
        [status, admin_note.trim(), req.user.id, id]
      );
      reportRow = rows[0];

      if (status === "approved") {
        await client.query(
          `UPDATE products
             SET status         = 'rejected',
                 rejection_note = $1,
                 reviewed_at    = NOW(),
                 updated_at     = NOW()
           WHERE id = $2`,
          [`[Report #${id}] Issue confirmed by admin: ${admin_note.trim()}`, existing[0].product_id]
        );
        await client.query(
          `INSERT INTO verification_logs
             (product_id, actor_id, action, prev_status, new_status, notes)
           VALUES ($1, $2, 'product_rejected', 'active', 'rejected', $3)`,
          [existing[0].product_id, req.user.id, admin_note.trim()]
        );
      }

      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      client.release();
      return next(err);
    }
    client.release();

    res.json({ success: true, data: reportRow });
  } catch (err) { next(err); }
};