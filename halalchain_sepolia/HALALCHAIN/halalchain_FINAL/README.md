# HalalChain

A blockchain-verified halal product certification system built on Ethereum Sepolia Testnet. HalalChain enables product submitters to request halal certification and allows administrators to approve certifications through a real on-chain transaction signed via MetaMask. Every issued certificate is immutably recorded on the Sepolia blockchain and publicly verifiable.

---

## Table of Contents

- [Architecture Overview](#architecture-overview)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Setup Guide](#setup-guide)
  - [1. Deploy the Smart Contract](#1-deploy-the-smart-contract)
  - [2. Configure Environment Variables](#2-configure-environment-variables)
  - [3. Setup the Database](#3-setup-the-database)
  - [4. Install Dependencies](#4-install-dependencies)
  - [5. Run the Application](#5-run-the-application)
- [Default Accounts](#default-accounts)
- [User Roles and Workflow](#user-roles-and-workflow)
- [Blockchain Integration](#blockchain-integration)
- [Verifying a Certificate](#verifying-a-certificate)
- [Checking Transactions on Etherscan](#checking-transactions-on-etherscan)
- [API Health Check](#api-health-check)
- [Resetting for a Fresh Demo](#resetting-for-a-fresh-demo)
- [Environment Variable Reference](#environment-variable-reference)
- [Important Notes](#important-notes)

---

## Architecture Overview

```
Submitter (Browser)
    |
    | Submit product via form
    v
Backend API (Node.js + Express)
    |
    | Store product in PostgreSQL
    v
Admin (Browser + MetaMask)
    |
    | Click Approve
    | MetaMask signs storeHash() transaction
    v
Sepolia Blockchain (Ethereum Testnet)
    |
    | Transaction confirmed, tx hash returned
    v
Backend API
    |
    | Save certificate + blockchain record to PostgreSQL
    | Generate PDF certificate + QR code
    v
Public Verification Page
    |
    | Recompute hash from DB data
    | Compare against on-chain hash
    v
Valid / Tampered result
```

**Key principle:** The blockchain does not store product details. It stores a single SHA-256 hash (fingerprint) of the certificate data. If any data is tampered with in the database after approval, the recomputed hash will not match the on-chain hash — making tampering detectable.

---

## Tech Stack

| Layer          | Technology                          |
|----------------|-------------------------------------|
| Smart Contract | Solidity 0.8.20, deployed on Sepolia |
| Backend        | Node.js, Express, PostgreSQL        |
| Frontend       | React, Vite, Tailwind CSS           |
| Blockchain SDK | ethers.js v6 (browser-side)         |
| Wallet         | MetaMask (admin signs transactions) |
| Certificate    | PDFKit, QRCode                      |
| Auth           | JWT (access + refresh tokens)       |

---

## Project Structure

```
halalchain_FINAL/
├── contracts/
│   └── HalalCertification.sol       # Smart contract source
├── backend/
│   ├── init.sql                     # Database schema
│   ├── .env                         # Environment variables (not committed)
│   ├── .env.example                 # Template for environment variables
│   └── src/
│       ├── controllers/             # Request handlers
│       ├── services/                # Business logic (blockchain, certificate, scheduler)
│       ├── routes/                  # API route definitions
│       ├── middleware/              # Auth, validation, upload, error handling
│       └── config/                  # Database, contract ABI, environment config
├── frontend/
│   ├── .env                         # Frontend environment variables
│   └── src/
│       ├── pages/                   # React page components
│       ├── components/              # Shared UI components
│       ├── utils/                   # API client, blockchain utilities
│       └── config/
│           └── contract.json        # Contract ABI for ethers.js
├── package.json                     # Root — runs both backend and frontend
└── README.md
```

---

## Prerequisites

Before running the project, ensure the following are installed and available:

- **Node.js** 18 or higher — https://nodejs.org
- **PostgreSQL** 14 or higher — https://www.postgresql.org
- **MetaMask** browser extension — https://metamask.io
- A MetaMask account with **Sepolia ETH** (for signing approval transactions)
- An **Infura** or **Alchemy** account for the Sepolia RPC endpoint

Get free Sepolia ETH from a faucet:
- https://sepoliafaucet.com
- https://faucet.quicknode.com/ethereum/sepolia

---

## Setup Guide

### 1. Deploy the Smart Contract

The smart contract must be deployed once to Sepolia before running the application.

1. Open **Remix IDE** at https://remix.ethereum.org
2. Create a new file named `HalalCertification.sol`
3. Paste the contents of `contracts/HalalCertification.sol`
4. Go to the **Solidity Compiler** tab:
   - Select compiler version `0.8.20`
   - Enable optimization with 200 runs
   - Click **Compile HalalCertification.sol**
5. Go to the **Deploy & Run Transactions** tab:
   - Set Environment to **Browser Extension**
   - In the dropdown that appears, select **Sepolia Testnet - MetaMask**
   - MetaMask will prompt you to connect — approve the connection
   - Ensure the active account is **Account 1 (Admin)**
   - Click **Deploy** and confirm the transaction in MetaMask
6. Wait for the transaction to confirm (10–30 seconds)
7. In the **Deployed Contracts** section, copy the full contract address (e.g. `0xAbc123...`)

> The contract only needs to be deployed once. The same address is used permanently unless you intentionally redeploy.

---

### 2. Configure Environment Variables

**Backend — `backend/.env`**

```env
PORT=5000
NODE_ENV=development
FRONTEND_URL=http://localhost:5173
BACKEND_URL=http://localhost:5000
PUBLIC_URL=http://localhost:5173

DB_HOST=localhost
DB_PORT=5432
DB_NAME=postgres
DB_USER=postgres
DB_PASSWORD=your_postgres_password

JWT_SECRET=your_jwt_secret_at_least_32_characters
JWT_REFRESH_SECRET=your_jwt_refresh_secret_at_least_32_characters
CERT_SIGN_SECRET=your_cert_sign_secret_at_least_32_characters

RPC_URL=https://sepolia.infura.io/v3/YOUR_INFURA_PROJECT_ID
CONTRACT_ADDRESS=0xYOUR_DEPLOYED_CONTRACT_ADDRESS
BLOCKCHAIN_NETWORK=sepolia
BLOCKCHAIN_OFFLINE=false
```

To get your `RPC_URL`:
1. Go to https://app.infura.io and sign in
2. Create a new API Key (type: Web3 API)
3. Open the project, go to **Endpoints**, select **Sepolia**
4. Copy the HTTPS URL — format: `https://sepolia.infura.io/v3/xxxxxxxxxxxxxxxx`

**Frontend — `frontend/.env`**

```env
VITE_API_URL=http://localhost:5000/api
VITE_BACKEND_URL=http://localhost:5000
VITE_CONTRACT_ADDRESS=0xYOUR_DEPLOYED_CONTRACT_ADDRESS
VITE_SEPOLIA_CHAIN_ID=11155111
```

**Backend — `backend/src/config/contract.json`**

Update the `address` field to match your deployed contract address:

```json
{
  "address": "0xYOUR_DEPLOYED_CONTRACT_ADDRESS",
  "network": "sepolia",
  "abi": [ ... ]
}
```

> Do not modify the `abi` array. Only update the `address` field.

---

### 3. Setup the Database

Run the schema file to create all required tables:

**macOS / Linux:**
```bash
psql -U postgres -d postgres -f backend/init.sql
```

**Windows (PowerShell):**
```powershell
& "C:\Program Files\PostgreSQL\17\bin\psql.exe" -U postgres -d postgres -f backend/init.sql
```

> Replace `17` with your installed PostgreSQL version if different. The schema is safe to re-run — all statements use `IF NOT EXISTS`.

---

### 4. Install Dependencies

From the `halalchain_FINAL` directory:

```bash
npm run install:all
```

This installs dependencies for the root, backend, and frontend in one command.

---

### 5. Run the Application

```bash
npm run dev
```

This starts both backend and frontend concurrently:

| Service  | URL                        |
|----------|----------------------------|
| Backend  | http://localhost:5000      |
| Frontend | http://localhost:5173      |

---

## Default Accounts

| Role      | Email                    | Password   |
|-----------|--------------------------|------------|
| Admin     | admin@halalchain.dev     | Admin@123  |
| Submitter | user@halalchain.dev      | User@123   |

---

## User Roles and Workflow

### Submitter

1. Login with the Submitter account
2. Click **Submit Product** and fill in product details including name, brand, category, manufacturer, ingredients, and requested certificate validity
3. After submission, the product appears in the list with **Pending** status
4. The submitter is notified when the product is approved or rejected via status updates

### Admin

1. Login with the Admin account
2. Open **Admin Dashboard** and find a pending product
3. Click **Review** and select **Start Review** — status changes to Under Review
4. Click **Review** again and select **Approve - Issue Certificate**
5. Select the certificate validity duration
6. Write a review note and click **Approve & Issue Certificate**
7. **MetaMask will open automatically** — confirm the transaction on Sepolia
8. Wait for blockchain confirmation (10–30 seconds)
9. Certificate is issued and the transaction hash is displayed with a direct link to Etherscan

---

## Blockchain Integration

When an admin approves a product, the following happens on-chain:

1. The frontend (via ethers.js) computes a SHA-256 hash of:
   ```
   productCode | manufacturer | issuedAt | expiredAt
   ```
2. The admin's MetaMask wallet signs and submits a `storeHash()` transaction to the deployed contract on Sepolia
3. After confirmation, the transaction hash and block number are sent to the backend
4. The backend saves the certificate record and blockchain record to PostgreSQL

This means:
- The admin's MetaMask wallet address is the transaction sender (visible on Etherscan)
- No private key is stored anywhere in the application
- The blockchain record cannot be altered after confirmation

---

## Verifying a Certificate

Any certificate can be verified publicly without logging in.

Navigate to:
```
http://localhost:5173/verify/:productCode
```

Or scan the QR code on any issued certificate PDF.

The verification process:
1. Backend fetches certificate data from PostgreSQL
2. Recomputes the SHA-256 hash from the stored data
3. Fetches the original hash from the smart contract on Sepolia
4. Compares the two hashes

| Result    | Meaning                                                       |
|-----------|---------------------------------------------------------------|
| **Valid** | Hash matches — certificate data has not been tampered with   |
| **Tampered** | Hash does not match — data has been altered after issuance |

---

## Checking Transactions on Etherscan

After any product approval, the transaction can be viewed publicly:

1. Open https://sepolia.etherscan.io
2. Search for the contract address or paste a transaction hash directly
3. Each approved product corresponds to one `storeHash` transaction in the contract's transaction history

The transaction hash is also shown in the AdminDashboard immediately after approval and is stored in the certificate PDF.

---

## API Health Check

Verify the backend is running and blockchain is connected:

```
GET http://localhost:5000/health
```

Expected response:
```json
{
  "status": "ok",
  "db": "ok",
  "blockchain": "online",
  "time": "2026-04-27T00:00:00.000Z"
}
```

If `blockchain` shows `offline`, check that `CONTRACT_ADDRESS` and `RPC_URL` are correctly set in `backend/.env`.

---

## Resetting for a Fresh Demo

To start completely fresh with no data:

**1. Reset the database:**

```bash
# macOS / Linux
psql -U postgres -d postgres -c "TRUNCATE products, certifications, blockchain_records, verification_logs, reports RESTART IDENTITY CASCADE;"
```

```powershell
# Windows PowerShell
& "C:\Program Files\PostgreSQL\17\bin\psql.exe" -U postgres -d postgres -c "TRUNCATE products, certifications, blockchain_records, verification_logs, reports RESTART IDENTITY CASCADE;"
```

**2. Redeploy the contract on Remix** (optional — only if you also want to clear on-chain history):
- Deploy a new instance of `HalalCertification.sol` on Remix
- Update `CONTRACT_ADDRESS` in `backend/.env`, `backend/src/config/contract.json`, and `frontend/.env`
- Restart the backend

> Blockchain data cannot be deleted. Redeploying creates a fresh contract at a new address, effectively starting a new on-chain history.

---

## Environment Variable Reference

| Variable             | Required | Description                                              |
|----------------------|----------|----------------------------------------------------------|
| `PORT`               | Yes      | Backend server port (default: 5000)                      |
| `DB_HOST`            | Yes      | PostgreSQL host                                          |
| `DB_PORT`            | Yes      | PostgreSQL port (default: 5432)                          |
| `DB_NAME`            | Yes      | PostgreSQL database name                                 |
| `DB_USER`            | Yes      | PostgreSQL username                                      |
| `DB_PASSWORD`        | Yes      | PostgreSQL password                                      |
| `JWT_SECRET`         | Yes      | Secret for signing JWT access tokens (min 32 chars)      |
| `JWT_REFRESH_SECRET` | Yes      | Secret for signing JWT refresh tokens (min 32 chars)     |
| `CERT_SIGN_SECRET`   | Yes      | Secret for certificate digital signature (min 32 chars)  |
| `RPC_URL`            | Yes      | Sepolia RPC endpoint from Infura or Alchemy              |
| `CONTRACT_ADDRESS`   | Yes      | Deployed HalalCertification contract address on Sepolia  |
| `BLOCKCHAIN_NETWORK` | Yes      | Must be `sepolia`                                        |
| `BLOCKCHAIN_OFFLINE` | Yes      | Set to `false` for live blockchain, `true` to disable    |

---

## Important Notes

- **MetaMask Account 1** (the deployer) must be active and on the Sepolia network when approving products. The approval transaction will fail if MetaMask is on a different network.
- **Account 2** is used only for the Submitter role in the application. It has no blockchain responsibilities.
- The **10-second validity option** is for demonstration purposes only. Certificates with 10s validity will expire almost immediately.
- `backend/.env` contains sensitive credentials. It is listed in `.gitignore` and must never be committed to version control.
- This project is an academic demonstration. It is not affiliated with or a replacement for the official BPJPH halal certification system.