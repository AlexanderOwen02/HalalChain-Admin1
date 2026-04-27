"use strict";
const router = require("express").Router();
const ctrl   = require("../controllers/certificate.controller");
const { authenticate }         = require("../middleware/auth.middleware");
const { validateProductCode }  = require("../middleware/validation.middleware");

router.use(authenticate);

router.get("/:productCode",                   validateProductCode, ctrl.getCertificate);
router.get("/:productCode/all",               validateProductCode, ctrl.getHistory);
router.get("/:productCode/pdf",               validateProductCode, ctrl.downloadPDF);
router.get("/:productCode/blockchain-verify", validateProductCode, ctrl.verifyOnBlockchain);

module.exports = router;
