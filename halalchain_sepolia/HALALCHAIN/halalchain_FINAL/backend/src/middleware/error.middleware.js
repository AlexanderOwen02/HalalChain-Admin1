"use strict";
const logger = require("../config/logger");

class AppError extends Error {
  constructor(message, statusCode = 500, code = null) {
    super(message);
    this.statusCode    = statusCode;
    this.code          = code;
    this.isOperational = true;
  }
}

function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  // FIX: Never send stack traces or raw DB errors to client
  const statusCode = err.statusCode || 500;
  const isOp       = !!err.isOperational;

  // Log all 500s and unexpected errors with full details
  if (!isOp || statusCode >= 500) {
    logger.error(`[${req.method} ${req.originalUrl}] ${err.message}`, {
      stack:  err.stack,
      user:   req.user?.id,
      body:   req.method !== "GET" ? sanitizeBody(req.body) : undefined,
    });
  } else {
    logger.warn(`[${req.method} ${req.originalUrl}] ${err.message}`);
  }

  // FIX: Never leak internal error details on 5xx
  const message = isOp ? err.message : "Internal server error.";
  const code    = err.code || (statusCode >= 500 ? "INTERNAL_ERROR" : "ERROR");

  // Handle multer / validation errors with correct status codes
  if (err.type === "entity.too.large") {
    return res.status(413).json({ success: false, error: "Request body too large.", code: "BODY_TOO_LARGE" });
  }
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ success: false, error: "Invalid JSON body.", code: "INVALID_JSON" });
  }

  res.status(statusCode).json({
    success: false,
    error:   message,
    message,     // frontend compat
    code,
  });
}

// Strip sensitive fields from logged request bodies
function sanitizeBody(body) {
  if (!body || typeof body !== "object") return body;
  const SENSITIVE = ["password", "password_hash", "token", "refreshToken", "secret", "privateKey"];
  const safe = { ...body };
  SENSITIVE.forEach(k => { if (k in safe) safe[k] = "[REDACTED]"; });
  return safe;
}

module.exports = { AppError, errorHandler };
