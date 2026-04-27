"use strict";
const multer = require("multer");
const path   = require("path");
const fs     = require("fs");
const crypto = require("crypto");

const UPLOAD_DIR  = path.join(process.cwd(), "uploads", "documents");
const MAX_SIZE    = 5 * 1024 * 1024; // 5 MB

// Allowed MIME types and their magic bytes
const ALLOWED = {
  "application/pdf": { ext: ".pdf", magic: [0x25, 0x50, 0x44, 0x46] },      // %PDF
  "image/jpeg":      { ext: ".jpg", magic: [0xFF, 0xD8, 0xFF] },
  "image/png":       { ext: ".png", magic: [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A] },
};

function ensureUploadDir() {
  if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}
ensureUploadDir();

// Sanitize filename: strip path traversal, keep only safe chars
function sanitizeFilename(original) {
  const base = path.basename(original)                 // strip directory components
    .replace(/[^a-zA-Z0-9._-]/g, "_")                  // replace unsafe chars
    .replace(/\.{2,}/g, ".")                            // collapse multiple dots
    .substring(0, 200);                                 // max length
  const ext = path.extname(base).toLowerCase();
  const stem = path.basename(base, ext).substring(0, 100) || "file";
  return `${stem}${ext}`;
}

// Verify file magic bytes against claimed MIME type
function checkMagicBytes(buffer, mimeType) {
  const rule = ALLOWED[mimeType];
  if (!rule) return false;
  if (buffer.length < rule.magic.length) return false;
  return rule.magic.every((byte, i) => buffer[i] === byte);
}

// multer: use memoryStorage to inspect magic bytes before writing to disk
const upload = multer({
  storage: multer.memoryStorage(),
  limits:  { fileSize: MAX_SIZE, files: 1 },
  fileFilter(_req, file, cb) {
    if (!ALLOWED[file.mimetype]) {
      return cb(Object.assign(new Error("Only PDF, JPG, PNG files are allowed."), { code: "INVALID_TYPE" }));
    }
    cb(null, true);
  },
});

// After multer buffers the file, validate magic bytes then persist to disk
function saveToDisk(req, res, next) {
  if (!req.file) return next();

  const { buffer, mimetype, originalname } = req.file;

  // Magic byte check — reject files whose content doesn't match declared MIME
  if (!checkMagicBytes(buffer, mimetype)) {
    return res.status(422).json({
      success: false,
      error:   "File content does not match declared type. Upload rejected.",
    });
  }

  // Build safe filename: random prefix + sanitized original name
  const safe     = sanitizeFilename(originalname);
  const ext      = path.extname(safe).toLowerCase() || ALLOWED[mimetype].ext;
  const stem     = path.basename(safe, ext);
  const prefix   = crypto.randomBytes(8).toString("hex");
  const filename = `${prefix}_${stem}${ext}`;

  // Final path traversal guard
  const dest = path.join(UPLOAD_DIR, filename);
  if (!dest.startsWith(UPLOAD_DIR + path.sep) && dest !== UPLOAD_DIR) {
    return res.status(400).json({ success: false, error: "Invalid file path." });
  }

  fs.writeFile(dest, buffer, (err) => {
    if (err) return next(err);
    req.file.filename = filename;
    req.file.path     = dest;
    req.file.webPath  = `/uploads/documents/${filename}`;
    next();
  });
}

// Error handler for multer errors
function handleUploadError(err, _req, res, next) {
  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({ success: false, error: "File too large. Maximum size is 5 MB." });
    }
    return res.status(400).json({ success: false, error: `Upload error: ${err.message}` });
  }
  if (err?.code === "INVALID_TYPE") {
    return res.status(422).json({ success: false, error: err.message });
  }
  next(err);
}

// Compose: parse → validate magic → save → errors
const uploadSingle = [upload.single("document"), saveToDisk, handleUploadError];

module.exports = { uploadSingle };
