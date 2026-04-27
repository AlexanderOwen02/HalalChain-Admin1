"use strict";
const router = require("express").Router();
const ctrl   = require("../controllers/product.controller");
const { authenticate, optionalAuthenticate, authorize } = require("../middleware/auth.middleware");
const { validate, body, validateId } = require("../middleware/validation.middleware");
const { uploadSingle }              = require("../middleware/upload.middleware");

// GET /products/browse - all active products (public, with optional auth for "exclude my products")
router.get("/browse", optionalAuthenticate, ctrl.browse);

router.use(authenticate);

// POST /products
router.post("/", [
  body("name").trim().notEmpty().withMessage("Product name is required").isLength({ max: 255 }),
  body("brand").trim().notEmpty().withMessage("Brand is required").isLength({ max: 255 }),
  body("category").trim().notEmpty().withMessage("Category is required").isLength({ max: 100 }),
  body("manufacturer").trim().notEmpty().withMessage("Manufacturer is required").isLength({ max: 255 }),
  body("description").optional().trim().isLength({ max: 2000 }),
  body("ingredients").optional().trim().isLength({ max: 5000 }),
  body("country_code").optional().trim().isLength({ min: 2, max: 3 }).matches(/^[A-Z]+$/i),
  validate,
], ctrl.create);

// GET /products
router.get("/", ctrl.list);

// GET /products/:id
router.get("/:id", validateId, ctrl.getOne);

// GET /products/:id/approve-data  (admin only) — pre-generates product_code, returns data for MetaMask tx
router.get("/:id/approve-data", authorize("admin"), validateId, ctrl.getApproveData);

// POST /products/:id/approve-onchain  (admin only) — finalizes approval after MetaMask tx
router.post("/:id/approve-onchain", authorize("admin"), [
  ...validateId,
  body("tx_hash").notEmpty().withMessage("tx_hash is required").matches(/^0x[a-f0-9]{64}$/i).withMessage("Invalid tx_hash format"),
  body("block_number").isInt({ min: 0 }).withMessage("block_number must be a non-negative integer"),
  body("issued_at").isISO8601().withMessage("issued_at must be a valid ISO date"),
  body("expired_at").isISO8601().withMessage("expired_at must be a valid ISO date"),
  body("content_hash").notEmpty().withMessage("content_hash is required"),
  body("notes").optional().trim().isLength({ max: 1000 }),
  body("validity_seconds").optional().isInt({ min: 1 }),
  validate,
], ctrl.approveOnChain);
router.patch("/:id/status", authorize("admin"), [
  ...validateId,
  body("action").isIn(["start_review", "approve", "reject"]).withMessage("Invalid action"),
  // DEMO MODE: max dinaikkan ke 999999 supaya nilai detik (10, 20, dst) bisa lewat validasi
  // Untuk produksi kembalikan ke: isInt({ min: 1, max: 5 })
  body("validity_years").optional().isInt({ min: 1, max: 200000000 }).withMessage("Validity must be between 1 and 999999"),
  body("notes")
    .if(body("action").equals("reject"))
    .notEmpty().withMessage("Notes are required when rejecting")
    .isLength({ max: 1000 }),
  validate,
], ctrl.updateStatus);

// POST /products/:id/resubmit
router.post("/:id/resubmit", validateId, ctrl.resubmit);

// POST /products/:id/renew
router.post("/:id/renew", validateId, ctrl.renew);

// POST /products/:id/documents  — secure file upload for supporting docs
router.post("/:id/documents", [
  ...validateId,
  ...uploadSingle,
], ctrl.uploadDocument);

// DELETE /products/:id  (admin only)
router.delete("/:id", authorize("admin"), [
  ...validateId,
  body("note").trim().notEmpty().withMessage("A deletion note is required.").isLength({ max: 500 }),
  validate,
], ctrl.deleteProduct);

module.exports = router;
