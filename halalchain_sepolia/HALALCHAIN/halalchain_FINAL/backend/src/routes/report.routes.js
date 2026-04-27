"use strict";
const router = require("express").Router();
const ctrl   = require("../controllers/report.controller");
const { authenticate, authorize } = require("../middleware/auth.middleware");
const { validate, body, validateId } = require("../middleware/validation.middleware");

router.use(authenticate);

router.post("/", authorize("user"), [
  body("product_id")
    .trim().notEmpty().withMessage("Product ID is required")
    .isUUID().withMessage("Valid product ID required"),
  body("message")
    .trim()
    .notEmpty().withMessage("Message is required")
    .isLength({ min: 10, max: 2000 }).withMessage("Message must be 10–2000 characters"),
  validate,
], ctrl.create);

router.get("/", ctrl.list);

router.get("/:id", validateId, ctrl.getOne);

router.patch("/:id/action", authorize("admin"), [
  ...validateId,
  body("status")
    .isIn(["approved", "rejected", "resubmission_requested"])
    .withMessage("Invalid status value"),
  body("admin_note")
    .trim()
    .notEmpty().withMessage("Admin note is required")
    .isLength({ max: 1000 }),
  validate,
], ctrl.action);

module.exports = router;
