"use strict";
const jwt = require("jsonwebtoken");

function generateAccessToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: "15m" }
  );
}

function generateRefreshToken(user) {
  return jwt.sign(
    { id: user.id },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: "7d" }
  );
}

/**
 * Token resolution order:
 *   1. HttpOnly cookie  (accessToken)
 *   2. Authorization: Bearer <token>  (legacy / API clients)
 */
function authenticate(req, res, next) {
  let token = req.cookies?.accessToken;

  if (!token) {
    const header = req.headers.authorization;
    if (header?.startsWith("Bearer ")) {
      token = header.split(" ")[1];
    }
  }

  if (!token) {
    return res.status(401).json({ success: false, error: "No token provided." });
  }

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch (err) {
    const expired = err.name === "TokenExpiredError";
    return res.status(401).json({
      success: false,
      error:   expired ? "Token expired." : "Invalid token.",
      code:    expired ? "TOKEN_EXPIRED"  : "TOKEN_INVALID",
    });
  }
}

function optionalAuthenticate(req, _res, next) {
  let token = req.cookies?.accessToken;

  if (!token) {
    const header = req.headers.authorization;
    if (header?.startsWith("Bearer ")) {
      token = header.split(" ")[1];
    }
  }

  if (!token) {
    req.user = null;
    next();
    return;
  }

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    req.user = null;
  }

  next();
}

function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, error: "Unauthenticated." });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        error: `Access denied. Required role: ${roles.join(" or ")}.`,
      });
    }
    next();
  };
}

module.exports = {
  authenticate,
  optionalAuthenticate,
  authorize,
  generateAccessToken,
  generateRefreshToken,
};
