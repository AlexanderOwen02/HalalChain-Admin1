"use strict";
require("dotenv").config();
const fs   = require("fs");
const path = require("path");
const { validateEnv } = require("./config/env");

// 0. Validate environment variables before anything else
validateEnv();

const app  = require("./app");
const pool = require("./config/database");
const { initializeDatabase } = require("./db_setup");
const { startScheduler }     = require("./services/scheduler.service");

const PORT = parseInt(process.env.PORT, 10) || 5000;

async function start() {
  process.stdout.write("=".repeat(50) + "\n");
  process.stdout.write("  HalalChain API — Starting up\n");
  process.stdout.write("=".repeat(50) + "\n");

  // ── 1. Database connection (retry 5×, 2s backoff) ──────────────────────
  let connected = false;
  for (let attempt = 1; attempt <= 5; attempt++) {
    try {
      await pool.query("SELECT 1");
      process.stdout.write(`[DB] Connected to PostgreSQL (${process.env.DB_HOST}:${process.env.DB_PORT}/${process.env.DB_NAME})\n`);
      connected = true;
      break;
    } catch (err) {
      process.stderr.write(`[DB] Connection attempt ${attempt}/5 failed: ${err.message}\n`);
      if (attempt === 1) {
        process.stderr.write(`[DB] Hint: Make sure PostgreSQL is running and the database '${process.env.DB_NAME}' exists.\n`);
        process.stderr.write(`[DB] Create it with: createdb -U ${process.env.DB_USER} ${process.env.DB_NAME}\n`);
      }
      if (attempt < 5) {
        const delay = 2000 * attempt;
        process.stderr.write(`[DB] Retrying in ${delay / 1000}s...\n`);
        await new Promise(r => setTimeout(r, delay));
      }
    }
  }

  if (!connected) {
    process.stderr.write("[DB] Could not connect after 5 attempts. Exiting.\n");
    process.exit(1);
  }

  // ── 2. Schema + seed ────────────────────────────────────────────────────
  await initializeDatabase();

  // ── 3. Blockchain mode detection ────────────────────────────────────────
  // In the new flow, signing happens in the browser via MetaMask.
  // Backend only needs CONTRACT_ADDRESS and RPC_URL to do read-only verification.
  const contractAddr = (process.env.CONTRACT_ADDRESS || "").trim();
  const rpcUrl       = (process.env.RPC_URL          || "").trim();
  const isOnline     = contractAddr !== "" &&
                       !contractAddr.startsWith("0xYOUR") &&
                       rpcUrl       !== "" &&
                       !rpcUrl.includes("YOUR_INFURA");

  if (!isOnline) {
    process.env.BLOCKCHAIN_OFFLINE = "true";
    process.stdout.write("[BLOCKCHAIN] Running in OFFLINE mode — set CONTRACT_ADDRESS and RPC_URL in backend/.env to enable.\n");
  } else {
    process.env.BLOCKCHAIN_OFFLINE = "false";
    process.stdout.write("[BLOCKCHAIN] Online mode — contract configured, read-only verification ready.\n");
    const contractJson = path.join(__dirname, "config/contract.json");
    if (!require("fs").existsSync(contractJson)) {
      process.stdout.write("[BLOCKCHAIN] WARNING: contract.json missing. Deploy via Remix IDE and update backend/src/config/contract.json.\n");
    }
  }

  // ── 4. Upload directories ───────────────────────────────────────────────
  const uploads = path.join(process.cwd(), "uploads");
  ["certificates", "qrcodes"].forEach(sub => {
    const dir = path.join(uploads, sub);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  });
  process.stdout.write(`[UPLOAD] Directories ready at: ${uploads}\n`);

  // ── 5. HTTP server ──────────────────────────────────────────────────────
  app.listen(PORT, () => {
    process.stdout.write("=".repeat(50) + "\n");
    process.stdout.write(`  API ready at http://localhost:${PORT}\n`);
    process.stdout.write(`  Environment : ${process.env.NODE_ENV}\n`);
    process.stdout.write(`  Blockchain  : ${process.env.BLOCKCHAIN_OFFLINE === "true" ? "OFFLINE" : "ONLINE"}\n`);
    process.stdout.write("=".repeat(50) + "\n");
    process.stdout.write("  Demo accounts:\n");
    process.stdout.write("    Admin : admin@halalchain.dev / Admin@123\n");
    process.stdout.write("    User  : user@halalchain.dev  / User@123\n");
    process.stdout.write("=".repeat(50) + "\n");
  });

  // ── 6. Background scheduler ─────────────────────────────────────────────
  startScheduler();
}

process.on("unhandledRejection", (reason) => {
  process.stderr.write(`[unhandledRejection] ${reason}\n`);
});
process.on("uncaughtException", (err) => {
  process.stderr.write(`[uncaughtException] ${err.message}\n${err.stack}\n`);
});

start();
