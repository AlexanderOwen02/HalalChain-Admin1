"use strict";
const { Pool } = require("pg");

// All DB env vars are validated and guaranteed present by env.js before this
// module is required. No fallbacks needed — fail loudly on misconfiguration.
const pool = new Pool({
  host:     process.env.DB_HOST,
  port:     parseInt(process.env.DB_PORT, 10),
  database: process.env.DB_NAME,
  user:     process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  // Connection pool tuning
  max:              10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

pool.on("error", (err) => {
  process.stderr.write(`[DB] Unexpected pool error: ${err.message}\n`);
});

module.exports = pool;
