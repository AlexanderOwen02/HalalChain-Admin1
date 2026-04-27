"use strict";
const cron = require("node-cron");
const pool = require("../config/database");
const { cleanupExpired } = require("./fileCleanup.service");

let isRunning    = false;
let scheduledTask = null;

async function runExpirationCheck() {
  if (isRunning) return;
  isRunning = true;
  try {
    const cleaned = await cleanupExpired();
    if (cleaned > 0) {
      process.stdout.write(`[Scheduler] Cleaned files for ${cleaned} expiring product(s).\n`);
    }
    await pool.query("SELECT expire_old_certifications()");
  } catch (err) {
    process.stderr.write(`[Scheduler] ERROR: ${err.message}\n`);
  } finally {
    isRunning = false;
  }
}

function startScheduler() {
  if (scheduledTask) return;
  scheduledTask = cron.schedule("*/5 * * * * *", async () => {
    try {
      await runExpirationCheck();
    } catch (err) {
      process.stderr.write(`[Scheduler] Unexpected error: ${err.message}\n`);
      isRunning = false;
    }
  });
}

function stopScheduler() {
  if (scheduledTask) {
    scheduledTask.destroy();
    scheduledTask = null;
  }
}

module.exports = { startScheduler, stopScheduler };