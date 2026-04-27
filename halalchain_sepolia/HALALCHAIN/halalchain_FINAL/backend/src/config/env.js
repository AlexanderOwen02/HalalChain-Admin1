"use strict";

const REQUIRED_VARS = [
  "JWT_SECRET",
  "JWT_REFRESH_SECRET",
  "DB_HOST",
  "DB_PORT",
  "DB_NAME",
  "DB_USER",
  "DB_PASSWORD",
  "CERT_SIGN_SECRET",
];

// Blockchain vars are fully optional but must be ALL set or ALL absent.
// SESUDAH
const BLOCKCHAIN_TRIGGER_VARS = ["CONTRACT_ADDRESS", "RPC_URL"];

function validateEnv() {
  const missing = REQUIRED_VARS.filter(v => !process.env[v] || !process.env[v].trim());
  if (missing.length > 0) {
    process.stderr.write(`[CRITICAL] Missing required env vars: ${missing.join(", ")}\n`);
    process.stderr.write(`[CRITICAL] Check your backend/.env file.\n`);
    process.exit(1);
  }

  if (process.env.JWT_SECRET.length < 32) {
    process.stderr.write("[CRITICAL] JWT_SECRET must be at least 32 characters.\n");
    process.exit(1);
  }

  if (process.env.JWT_REFRESH_SECRET.length < 32) {
    process.stderr.write("[CRITICAL] JWT_REFRESH_SECRET must be at least 32 characters.\n");
    process.exit(1);
  }

  if (process.env.CERT_SIGN_SECRET.length < 32) {
    process.stderr.write("[CRITICAL] CERT_SIGN_SECRET must be at least 32 characters.\n");
    process.exit(1);
  }

  // Detect partial blockchain config
  const bcSet  = BLOCKCHAIN_TRIGGER_VARS.filter(v => process.env[v] && process.env[v].trim());
  const bcMiss = BLOCKCHAIN_TRIGGER_VARS.filter(v => !process.env[v] || !process.env[v].trim());

  if (bcSet.length > 0 && bcMiss.length > 0) {
    process.stderr.write(
      `[CRITICAL] Partial blockchain config — set: ${bcSet.join(", ")} | missing: ${bcMiss.join(", ")}\n`
    );
    process.stderr.write(
      "[CRITICAL] Either set ALL of WALLET_PRIVATE_KEY + CONTRACT_ADDRESS + RPC_URL, or leave them all blank for offline mode.\n"
    );
    process.exit(1);
  }

  // Safe defaults
  process.env.PORT         = process.env.PORT         || "5000";
  process.env.NODE_ENV     = process.env.NODE_ENV     || "development";
  process.env.FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:5173";
  process.env.BACKEND_URL  = process.env.BACKEND_URL  || "http://localhost:5000";

  if (bcSet.length === BLOCKCHAIN_TRIGGER_VARS.length && !process.env.RPC_URL) {
    process.env.RPC_URL = "http://127.0.0.1:8545";
  }
}

module.exports = { validateEnv };
