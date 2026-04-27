"use strict";
const express      = require("express");
const cors         = require("cors");
const helmet       = require("helmet");
const morgan       = require("morgan");
const cookieParser = require("cookie-parser");
const path         = require("path");
const pool         = require("./config/database");

const authRoutes    = require("./routes/auth.routes");
const productRoutes = require("./routes/product.routes");
const reportRoutes  = require("./routes/report.routes");
const certRoutes    = require("./routes/certificate.routes");
const publicRoutes  = require("./routes/public.routes");
const { errorHandler } = require("./middleware/error.middleware");

const app = express();

app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));

const allowedOrigins = [
  process.env.PUBLIC_URL   || "http://localhost:5173",
  process.env.FRONTEND_URL || "http://localhost:5173",
  "http://localhost:3000",
  "http://127.0.0.1:5173",
];

app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin) || process.env.NODE_ENV === "development") {
      callback(null, true);
    } else {
      callback(new Error("Not allowed by CORS"));
    }
  },
  credentials: true,
}));

app.use(morgan("dev"));
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());


// Serve uploaded files (certificates, QR codes)
const uploadsDir = path.join(process.cwd(), "uploads");
app.use("/uploads", (req, res, next) => {
  const safePath = path.normalize(req.path);
  if (safePath.includes("..")) return res.status(400).end();
  next();
}, express.static(uploadsDir));

// Health check
app.get("/health", async (_, res) => {
  const checks = {
    status:     "ok",
    db:         "ok",
    blockchain: process.env.BLOCKCHAIN_OFFLINE === "true" ? "offline" : "online",
    time:       new Date().toISOString(),
  };
  try {
    await pool.query("SELECT 1");
  } catch {
    checks.db     = "error";
    checks.status = "degraded";
  }
  if (checks.blockchain === "offline") checks.status = "degraded";
  res.status(checks.status === "ok" ? 200 : 503).json(checks);
});

app.use("/api/auth",         authRoutes);
app.use("/api/products",     productRoutes);
app.use("/api/reports",      reportRoutes);
app.use("/api/certificates", certRoutes);
app.use("/api/public",       publicRoutes);

app.use((_, res) => res.status(404).json({ success: false, error: "Route not found." }));
app.use(errorHandler);

module.exports = app;