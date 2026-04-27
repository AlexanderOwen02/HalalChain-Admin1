"use strict";
const { ethers } = require("ethers");
const crypto     = require("crypto");
const fs         = require("fs");
const path       = require("path");

const CONTRACT_PATH = path.join(__dirname, "../config/contract.json");

function loadContractInfo() {
  if (!fs.existsSync(CONTRACT_PATH)) return null;
  try {
    return JSON.parse(fs.readFileSync(CONTRACT_PATH, "utf8"));
  } catch {
    return null;
  }
}

function isOffline() {
  return process.env.BLOCKCHAIN_OFFLINE === "true";
}

function getProvider() {
  const url = process.env.RPC_URL || "http://127.0.0.1:8545";
  return new ethers.JsonRpcProvider(url);
}

function getSignerContract() {
  const info = loadContractInfo();
  if (!info) throw new Error("contract.json not found. Deploy the contract first.");

  const pk = process.env.WALLET_PRIVATE_KEY;
  // WALLET_PRIVATE_KEY is only needed for server-side signing (offline fallback).
  // In the normal flow, MetaMask signs from the frontend.
  if (!pk || pk.startsWith("0xYOUR")) {
    throw new Error("WALLET_PRIVATE_KEY is not configured. Set it in backend/.env if server-side signing is needed.");
  }

  const address = process.env.CONTRACT_ADDRESS || info.address;
  if (!address) throw new Error("Contract address not configured.");

  const signer = new ethers.Wallet(pk, getProvider());
  return new ethers.Contract(address, info.abi, signer);
}

function getReadContract() {
  try {
    const info = loadContractInfo();
    if (!info) return null;
    const address = process.env.CONTRACT_ADDRESS || info.address;
    if (!address) return null;
    return new ethers.Contract(address, info.abi, getProvider());
  } catch {
    return null;
  }
}

/**
 * SHA-256 content hash.
 * Field order must be identical across storeHash / verifyHash.
 */
function computeHash(productCode, manufacturer, issuedAt, expiredAt) {
  const raw = `${productCode}|${manufacturer}|${issuedAt}|${expiredAt}`;
  return "0x" + crypto.createHash("sha256").update(raw, "utf8").digest("hex");
}

/**
 * On-chain metadata commitment.
 * Matches: keccak256(abi.encodePacked(manufacturer, issuedAt, expiredAt))
 */
function computeMetadataCommitment(manufacturer, issuedAt, expiredAt) {
  return ethers.keccak256(
    ethers.solidityPacked(
      ["string", "string", "string"],
      [manufacturer, issuedAt, expiredAt]
    )
  );
}

/**
 * Store a certificate hash on the blockchain.
 * In offline mode, records a deterministic hash locally without touching any RPC.
 */
async function storeHash(productCode, manufacturer, issuedAt, expiredAt) {
  const hexHash = computeHash(productCode, manufacturer, issuedAt, expiredAt);

  if (isOffline()) {
    process.stdout.write(`[Blockchain] Offline mode — hash computed locally: ${hexHash.slice(0, 18)}...\n`);
    return {
      hash:        hexHash,
      txid:        null,
      blockNumber: null,
      gasUsed:     "0",
      offline:     true,
    };
  }

  const metadataCommitment = computeMetadataCommitment(manufacturer, issuedAt, expiredAt);

  let contract;
  try {
    contract = getSignerContract();
  } catch (err) {
    throw new Error(`Blockchain not available: ${err.message}`);
  }
  
  const tx = await contract.storeHash(hexHash, productCode, metadataCommitment);

  const receipt = await Promise.race([
    tx.wait(),
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error("Transaction timed out after 30s")), 30000)
    ),
  ]);

  if (!receipt) throw new Error("Transaction receipt is null.");

  process.stdout.write(`[Blockchain] Hash stored. TX: ${receipt.hash} Block: ${receipt.blockNumber}\n`);

  return {
    hash:        hexHash,
    txid:        receipt.hash,
    blockNumber: receipt.blockNumber,
    gasUsed:     receipt.gasUsed?.toString() || "0",
    offline:     false,
  };
}

/**
 * Verify hash against the specific productCode on-chain.
 */
async function verifyHash(productCode, manufacturer, issuedAt, expiredAt) {
  const localHash = computeHash(productCode, manufacturer, issuedAt, expiredAt);

  if (isOffline()) {
    return {
      result:    "BLOCKCHAIN_UNAVAILABLE",
      localHash,
      onChain:   false,
      message:   "Blockchain is in offline mode. Set BLOCKCHAIN_OFFLINE=false and configure RPC_URL to enable on-chain verification.",
    };
  }

  const contract = getReadContract();
  if (!contract) {
    return {
      result:    "BLOCKCHAIN_UNAVAILABLE",
      localHash,
      onChain:   false,
      message:   "Contract not deployed or contract.json missing.",
    };
  }

  try {
    const [valid] = await Promise.race([
      contract.verifyProductHash(localHash, productCode),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error("RPC timeout after 10s")), 10000)
      ),
    ]);

    return {
      result:    valid ? "VALID" : "TAMPERED",
      localHash,
      onChain:   Boolean(valid),
    };
  } catch (err) {
    process.stderr.write(`[Blockchain] verifyHash RPC error: ${err.message}\n`);
    return {
      result:    "BLOCKCHAIN_UNAVAILABLE",
      localHash,
      onChain:   false,
      message:   `RPC error: ${err.message}`,
    };
  }
}

module.exports = { computeHash, computeMetadataCommitment, storeHash, verifyHash, isOffline };
