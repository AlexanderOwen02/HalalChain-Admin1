"use strict";
const fs   = require("fs");
const path = require("path");
const env  = path.join(__dirname, "..", "backend", ".env");

let txt = fs.readFileSync(env, "utf8");

// hanya set offline flag
txt = txt.replace(/^BLOCKCHAIN_OFFLINE=.*/m, "BLOCKCHAIN_OFFLINE=false");

// JANGAN hapus ini
// txt = txt.replace(/^WALLET_PRIVATE_KEY=.*/m, "WALLET_PRIVATE_KEY=");
// txt = txt.replace(/^CONTRACT_ADDRESS=.*/m, "CONTRACT_ADDRESS=");

fs.writeFileSync(env, txt);

process.stdout.write("[HalalChain] Blockchain mode: ONLINE\n");