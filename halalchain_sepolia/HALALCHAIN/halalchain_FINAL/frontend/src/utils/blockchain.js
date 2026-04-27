import { ethers } from "ethers";
import contractJson from "../config/contract.json";

const SEPOLIA_CHAIN_ID     = 11155111;
const SEPOLIA_CHAIN_ID_HEX = "0xaa36a7";

// ── Network helpers ──────────────────────────────────────────────────────────

async function ensureSepoliaNetwork() {
  const chainIdHex = await window.ethereum.request({ method: "eth_chainId" });
  if (parseInt(chainIdHex, 16) !== SEPOLIA_CHAIN_ID) {
    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: SEPOLIA_CHAIN_ID_HEX }],
      });
    } catch (err) {
      throw new Error(
        `Switch MetaMask to Sepolia Testnet and try again. (${err.message})`
      );
    }
  }
}

async function getSignerAndProvider() {
  if (!window.ethereum) {
    throw new Error(
      "MetaMask is not installed. Please install the MetaMask browser extension."
    );
  }

  const accounts = await window.ethereum.request({
    method: "eth_requestAccounts",
  });

  if (!accounts || accounts.length === 0) {
    throw new Error("No account found in MetaMask. Please unlock MetaMask.");
  }

  await ensureSepoliaNetwork();

  const provider = new ethers.BrowserProvider(window.ethereum);
  const signer   = await provider.getSigner();
  return { signer, provider, address: accounts[0] };
}

// ── Hash computation (must match blockchain.service.js exactly) ──────────────

/**
 * SHA-256 content hash.
 * Matches server: sha256(`${productCode}|${manufacturer}|${issuedAt}|${expiredAt}`)
 */
async function computeContentHash(productCode, manufacturer, issuedAt, expiredAt) {
  const raw     = `${productCode}|${manufacturer}|${issuedAt}|${expiredAt}`;
  const encoded = new TextEncoder().encode(raw);
  const buf     = await crypto.subtle.digest("SHA-256", encoded);
  return (
    "0x" +
    Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
  );
}

/**
 * On-chain metadata commitment.
 * Matches server: keccak256(abi.encodePacked(manufacturer, issuedAt, expiredAt))
 */
function computeMetadataCommitment(manufacturer, issuedAt, expiredAt) {
  return ethers.keccak256(
    ethers.solidityPacked(
      ["string", "string", "string"],
      [manufacturer, issuedAt, expiredAt]
    )
  );
}

// ── Main export ──────────────────────────────────────────────────────────────

/**
 * Connect MetaMask, compute hashes, call storeHash() on the deployed contract,
 * wait for confirmation, and return { txHash, blockNumber, contentHash }.
 *
 * @param {string}   productCode
 * @param {string}   manufacturer
 * @param {string}   issuedAt    — ISO-8601 string
 * @param {string}   expiredAt   — ISO-8601 string
 * @param {Function} onStatus    — (message: string) => void  progress callback
 */
async function storeHashOnChain(
  productCode,
  manufacturer,
  issuedAt,
  expiredAt,
  onStatus = () => {}
) {
  const contractAddress = import.meta.env.VITE_CONTRACT_ADDRESS;
  if (!contractAddress || contractAddress.startsWith("0xYOUR")) {
    throw new Error(
      "VITE_CONTRACT_ADDRESS is not configured in frontend/.env"
    );
  }

  onStatus("Connecting to MetaMask...");
  const { signer } = await getSignerAndProvider();

  const contract = new ethers.Contract(contractAddress, contractJson.abi, signer);

  onStatus("Computing certificate hash...");
  const contentHash        = await computeContentHash(productCode, manufacturer, issuedAt, expiredAt);
  const metadataCommitment = computeMetadataCommitment(manufacturer, issuedAt, expiredAt);

  onStatus("Confirm the transaction in MetaMask...");
  let tx;
  try {
    tx = await contract.storeHash(contentHash, productCode, metadataCommitment);
  } catch (err) {
    // User rejected
    if (err.code === 4001 || err.code === "ACTION_REJECTED") {
      throw new Error("Transaction was rejected in MetaMask.");
    }
    // Contract revert
    if (err.reason) {
      throw new Error(`Contract rejected the transaction: ${err.reason}`);
    }
    throw new Error(`Transaction failed: ${err.message}`);
  }

  onStatus(`Transaction submitted. Waiting for confirmation on Sepolia...`);
  let receipt;
  try {
    receipt = await Promise.race([
      tx.wait(),
      new Promise((_, reject) =>
        setTimeout(
          () => reject(new Error("Transaction timed out after 90 seconds.")),
          90000
        )
      ),
    ]);
  } catch (err) {
    throw new Error(`Waiting for confirmation failed: ${err.message}`);
  }

  if (!receipt || receipt.status === 0) {
    throw new Error("Transaction was reverted on-chain.");
  }

  return {
    txHash:      receipt.hash,
    blockNumber: Number(receipt.blockNumber),
    contentHash,
  };
}

export {
  storeHashOnChain,
  computeContentHash,
  computeMetadataCommitment,
  getSignerAndProvider,
};
