"use strict";
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const jwt    = require("jsonwebtoken");
const pool   = require("../config/database");
const { generateAccessToken, generateRefreshToken } = require("../middleware/auth.middleware");
const { AppError } = require("../middleware/error.middleware");

const IS_PROD = process.env.NODE_ENV === "production";

const COOKIE_BASE = {
  httpOnly: true,
  secure:   IS_PROD,
  sameSite: "strict",
  path:     "/",
};
const ACCESS_OPTS  = { ...COOKIE_BASE, maxAge: 15 * 60 * 1000 };           // 15 min
const REFRESH_OPTS = { ...COOKIE_BASE, maxAge: 7  * 24 * 60 * 60 * 1000 }; // 7 days

function setAuthCookies(res, accessToken, refreshToken) {
  res.cookie("accessToken",  accessToken,  ACCESS_OPTS);
  res.cookie("refreshToken", refreshToken, REFRESH_OPTS);
}

function clearAuthCookies(res) {
  res.clearCookie("accessToken",  COOKIE_BASE);
  res.clearCookie("refreshToken", COOKIE_BASE);
}

async function saveRefreshToken(userId, token) {
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  await pool.query(
    `INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, $3)
     ON CONFLICT (token_hash) DO UPDATE SET expires_at = EXCLUDED.expires_at`,
    [userId, tokenHash, expiresAt]
  );
}

// POST /auth/register
exports.register = async (req, res, next) => {
  try {
    const { name, email, password, organization } = req.body;

    const { rows: exists } = await pool.query(
      "SELECT id FROM users WHERE LOWER(email) = LOWER($1)", [email]
    );
    if (exists.length) throw new AppError("Email already registered.", 409);

    const hash = await bcrypt.hash(password, 12);
    const { rows } = await pool.query(
      `INSERT INTO users (name, email, password_hash, role, organization)
       VALUES ($1, $2, $3, 'user', $4)
       RETURNING id, name, email, role`,
      [name, email, hash, organization || null]
    );
    const user = rows[0];

    const accessToken  = generateAccessToken(user);
    const refreshToken = generateRefreshToken(user);
    await saveRefreshToken(user.id, refreshToken);

    setAuthCookies(res, accessToken, refreshToken);
    res.status(201).json({ success: true, data: { user } });
  } catch (err) { next(err); }
};

// POST /auth/login
exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    const { rows } = await pool.query(
      "SELECT * FROM users WHERE LOWER(email) = LOWER($1) AND is_active = TRUE",
      [email]
    );
    const user = rows[0];
    if (!user) throw new AppError("Invalid credentials.", 401);

    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) throw new AppError("Invalid credentials.", 401);

    const safe = { id: user.id, name: user.name, email: user.email, role: user.role };
    const accessToken  = generateAccessToken(safe);
    const refreshToken = generateRefreshToken(safe);
    await saveRefreshToken(user.id, refreshToken);

    setAuthCookies(res, accessToken, refreshToken);
    res.json({ success: true, data: { user: safe } });
  } catch (err) { next(err); }
};

// POST /auth/refresh — Refresh Token Rotation
// Reads the refresh token from the HttpOnly cookie (or request body for API clients).
// The consumed token is revoked immediately; a new pair is issued.
exports.refresh = async (req, res, next) => {
  try {
    const incomingToken = req.cookies?.refreshToken || req.body?.refreshToken;
    if (!incomingToken) throw new AppError("Refresh token required.", 400);

    let decoded;
    try {
      decoded = jwt.verify(incomingToken, process.env.JWT_REFRESH_SECRET);
    } catch {
      clearAuthCookies(res);
      throw new AppError("Invalid or expired refresh token.", 401);
    }

    const tokenHash = crypto.createHash("sha256").update(incomingToken).digest("hex");
    const { rows } = await pool.query(
      "SELECT * FROM refresh_tokens WHERE token_hash = $1 AND revoked = FALSE AND expires_at > NOW()",
      [tokenHash]
    );
    if (!rows.length) {
      clearAuthCookies(res);
      throw new AppError("Refresh token has been revoked or expired.", 401);
    }

    // Revoke the consumed token before issuing the next one
    await pool.query(
      "UPDATE refresh_tokens SET revoked = TRUE WHERE token_hash = $1",
      [tokenHash]
    );

    const { rows: uRows } = await pool.query(
      "SELECT id, name, email, role FROM users WHERE id = $1 AND is_active = TRUE",
      [decoded.id]
    );
    if (!uRows.length) throw new AppError("User not found or inactive.", 401);

    const newAccessToken  = generateAccessToken(uRows[0]);
    const newRefreshToken = generateRefreshToken(uRows[0]);
    await saveRefreshToken(uRows[0].id, newRefreshToken);

    setAuthCookies(res, newAccessToken, newRefreshToken);
    res.json({ success: true, data: { message: "Tokens refreshed." } });
  } catch (err) { next(err); }
};

// POST /auth/logout
// Does not require a valid access token — the refresh token alone is sufficient.
exports.logout = async (req, res, next) => {
  try {
    const incomingToken = req.cookies?.refreshToken || req.body?.refreshToken;
    if (incomingToken) {
      const tokenHash = crypto.createHash("sha256").update(incomingToken).digest("hex");
      await pool.query(
        "UPDATE refresh_tokens SET revoked = TRUE WHERE token_hash = $1",
        [tokenHash]
      );
    }
    clearAuthCookies(res);
    res.json({ success: true, message: "Logged out." });
  } catch (err) { next(err); }
};

// GET /auth/me
exports.me = async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      "SELECT id, name, email, role, organization, created_at FROM users WHERE id = $1",
      [req.user.id]
    );
    if (!rows.length) throw new AppError("User not found.", 404);
    res.json({ success: true, data: rows[0] });
  } catch (err) { next(err); }
};
