"use strict";
const router = require("express").Router();
const ctrl   = require("../controllers/public.controller");
const { validateProductCode } = require("../middleware/validation.middleware");

// No auth — called from QR code links
router.get("/verify/:productCode",           validateProductCode, ctrl.verify);
router.get("/products/:productCode/history", validateProductCode, ctrl.history);

module.exports = router;
