"use strict";
const { validationResult, body, param, query } = require("express-validator");
const { AppError } = require("./error.middleware");

function validate(req, res, next) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const msg = errors.array().map(e => `${e.path}: ${e.msg}`).join("; ");
    return next(new AppError(`Validation failed: ${msg}`, 422));
  }
  next();
}

// Validates :id as either a valid UUID or a product code (HL-YYYY-NNNNNN)
const validateId = [
  param("id")
    .trim()
    .notEmpty().withMessage("ID is required")
    .custom((value) => {
      const uuidRe  = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      const codeRe  = /^[A-Z0-9_-]{2,30}$/i;
      if (!uuidRe.test(value) && !codeRe.test(value)) {
        throw new Error("ID must be a valid UUID or product code");
      }
      return true;
    }),
  validate,
];

function validateUUIDParam(paramName) {
  return [
    param(paramName)
      .trim()
      .notEmpty().withMessage(`${paramName} is required`)
      .isUUID().withMessage(`${paramName} must be a valid UUID (v1-v5)`),
    validate,
  ];
}

const validateProductCode = [
  param("productCode")
    .trim()
    .notEmpty().withMessage("Product code is required")
    .matches(/^[A-Z0-9_-]+$/i).withMessage("Invalid product code format")
    .isLength({ max: 50 }).withMessage("Product code too long"),
  validate,
];

module.exports = {
  validate,
  body,
  param,
  query,
  validateId,
  validateProductCode,
  validateUUIDParam,
};
