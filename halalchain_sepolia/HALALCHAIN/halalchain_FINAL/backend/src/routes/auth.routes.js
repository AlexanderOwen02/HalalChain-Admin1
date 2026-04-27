"use strict";
const router = require("express").Router();
const ctrl   = require("../controllers/auth.controller");
const { authenticate }   = require("../middleware/auth.middleware");
const { validate, body } = require("../middleware/validation.middleware");

router.post("/register", [
  body("name")
    .trim().notEmpty().withMessage("Name is required")
    .isLength({ min: 2, max: 100 }).withMessage("Name must be 2-100 characters"),
  body("email")
    .isEmail().withMessage("Valid email is required")
    .normalizeEmail()
    .isLength({ max: 254 }),
  body("password")
    .isLength({ min: 8, max: 128 }).withMessage("Password must be 8-128 characters"),
  body("organization")
    .optional().trim().isLength({ max: 255 }),
  validate,
], ctrl.register);

router.post("/login", [
  body("email")
    .isEmail().withMessage("Valid email is required")
    .normalizeEmail()
    .isLength({ max: 254 }),
  body("password")
    .notEmpty().withMessage("Password is required")
    .isLength({ max: 128 }),
  validate,
], ctrl.login);

// refreshToken is optional in body — it may arrive via HttpOnly cookie instead
router.post("/refresh", [
  body("refreshToken").optional().isString(),
  validate,
], ctrl.refresh);

// Logout does NOT require a valid access token.
// The refresh token (cookie or body) is sufficient to revoke the session.
router.post("/logout", ctrl.logout);

router.get("/me", authenticate, ctrl.me);

module.exports = router;
