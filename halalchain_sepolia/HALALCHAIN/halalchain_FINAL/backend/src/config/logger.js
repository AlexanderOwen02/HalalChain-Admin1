"use strict";

const isDev = process.env.NODE_ENV !== "production";

// Consistent API: all methods accept (message, meta)
// meta can be an Error, a plain object, or omitted.
const logger = {
  info(msg, meta) {
    const ts = new Date().toISOString();
    const extra = formatMeta(meta);
    process.stdout.write(`[${ts}] INFO: ${msg}${extra}\n`);
  },

  warn(msg, meta) {
    const ts = new Date().toISOString();
    const extra = formatMeta(meta);
    process.stdout.write(`[${ts}] WARN: ${msg}${extra}\n`);
  },

  error(msg, meta) {
    const ts = new Date().toISOString();
    let out = `[${ts}] ERROR: ${msg}`;
    if (meta) {
      if (meta instanceof Error) {
        out += ` | ${meta.message}`;
        if (isDev && meta.stack) out += `\n${meta.stack}`;
      } else if (typeof meta === "object") {
        // Plain object — e.g. { stack, user, body } from error.middleware
        if (meta.stack)  out += `\n${meta.stack}`;
        if (meta.user)   out += ` | user=${meta.user}`;
        if (meta.body)   out += ` | body=${JSON.stringify(meta.body)}`;
      }
    }
    process.stderr.write(`${out}\n`);
  },
};

function formatMeta(meta) {
  if (!meta) return "";
  if (meta instanceof Error) return ` | ${meta.message}`;
  if (typeof meta === "string") return ` | ${meta}`;
  if (typeof meta === "object") {
    try { return " | " + JSON.stringify(meta); } catch { return ""; }
  }
  return "";
}

module.exports = logger;
