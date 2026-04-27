# Deploy HalalCertification ke Sepolia via Remix IDE

## Persiapan

1. Pastikan MetaMask sudah terpasang di browser.
2. Pastikan kedua wallet MetaMask (Account 1 = Admin, Account 2 = User/Submitter) sudah punya Sepolia ETH.
   Faucet gratis: https://sepoliafaucet.com atau https://faucet.quicknode.com/ethereum/sepolia
3. Buat akun di Infura (https://app.infura.io) atau Alchemy (https://dashboard.alchemy.com)
   untuk mendapatkan RPC endpoint Sepolia.

---

## Langkah Deploy

### 1. Buka Remix IDE
Buka https://remix.ethereum.org di browser.

### 2. Buat file contract
Di panel kiri, buat file baru: `HalalCertification.sol`
Paste isi dari `contracts/HalalCertification.sol` ke file tersebut.

### 3. Compile
- Klik tab "Solidity Compiler" (ikon S di sidebar kiri).
- Pilih compiler version: `0.8.20`.
- Aktifkan "Enable optimization" dengan runs: 200.
- Klik "Compile HalalCertification.sol".
- Pastikan tidak ada error merah.

### 4. Deploy ke Sepolia
- Klik tab "Deploy & Run Transactions" (ikon Ethereum di sidebar kiri).
- Pada dropdown "Environment", pilih **Injected Provider - MetaMask**.
- MetaMask akan muncul, pilih **Account 1 (Admin)** dan pastikan network-nya **Sepolia**.
- Pastikan contract yang dipilih adalah `HalalCertification`.
- Klik tombol **Deploy**.
- Konfirmasi transaksi di MetaMask. Tunggu hingga selesai.
- Setelah sukses, akan muncul contract address di bagian bawah panel "Deployed Contracts".
  Contoh: `0xAbCd1234...`
- Salin address tersebut.

---

## Konfigurasi Backend

### 5. Update backend/.env
Buka file `backend/.env` dan isi nilai berikut:

```
RPC_URL=https://sepolia.infura.io/v3/YOUR_INFURA_PROJECT_ID
WALLET_PRIVATE_KEY=0xYOUR_ADMIN_PRIVATE_KEY
CONTRACT_ADDRESS=0xALAMAT_HASIL_DEPLOY_DI_REMIX
BLOCKCHAIN_OFFLINE=false
```

- `RPC_URL`: ambil dari dashboard Infura/Alchemy, pilih endpoint Sepolia.
- `WALLET_PRIVATE_KEY`: export private key MetaMask Account 1 (Admin).
  Cara export: MetaMask > klik nama akun > Account Details > Export Private Key.
  **Jangan share private key ini ke siapapun.**
- `CONTRACT_ADDRESS`: address hasil deploy di langkah 4.

### 6. Update backend/src/config/contract.json
Ganti nilai `address` dengan contract address hasil deploy:

```json
{
  "address": "0xALAMAT_HASIL_DEPLOY_DI_REMIX",
  "network": "sepolia",
  ...
}
```
Field `abi` tidak perlu diubah.

---

## Autorisasi Writer (Opsional)

Backend menggunakan `WALLET_PRIVATE_KEY` (Admin) untuk memanggil `storeHash`.
Karena deployer (Account 1) sudah otomatis menjadi `authorizedWriter`, tidak perlu langkah
tambahan selama `WALLET_PRIVATE_KEY` = private key Account 1.

Jika ingin menggunakan wallet terpisah sebagai backend signer:
- Di Remix, di bagian "Deployed Contracts", expand contract yang sudah di-deploy.
- Cari fungsi `authorizeWriter`.
- Masukkan address wallet backend, klik "transact".
- Konfirmasi di MetaMask.

---

## Verifikasi

Setelah backend restart, cek endpoint:
```
GET http://localhost:5000/health
```
Blockchain status harus `online`.

Untuk verifikasi contract di Sepolia Etherscan:
https://sepolia.etherscan.io/address/0xALAMAT_HASIL_DEPLOY
