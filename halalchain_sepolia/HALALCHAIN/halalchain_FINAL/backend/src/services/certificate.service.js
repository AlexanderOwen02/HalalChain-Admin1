"use strict";
const PDFDocument   = require("pdfkit");
const QRCode        = require("qrcode");
const crypto        = require("crypto");
const fs            = require("fs");
const path          = require("path");
const pool          = require("../config/database");
const blockchain    = require("./blockchain.service");
const { cleanupByCode } = require("./fileCleanup.service");

const UPLOADS = path.join(process.cwd(), "uploads");
const CERTS   = path.join(UPLOADS, "certificates");
const QRS     = path.join(UPLOADS, "qrcodes");

function ensureDirs() {
  [UPLOADS, CERTS, QRS].forEach(d => {
    if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
  });
}
ensureDirs();

const C = {
  darkGreen:  "#1B5E20",
  green:      "#2E7D32",
  lightGreen: "#E8F5E9",
  gold:       "#C9A227",
  goldLight:  "#F5E6B0",
  white:      "#FFFFFF",
  textDark:   "#1A1A1A",
  textMid:    "#3D3D3D",
  textLight:  "#6B6B6B",
  border:     "#C8E6C9",
};

async function generateProductCode(countryCode) {
  const year   = new Date().getFullYear();
  const client = await pool.connect();
  try {
    const { rows } = await client.query(
      "SELECT generate_product_code($1, $2::SMALLINT) AS code",
      [countryCode || "ID", year]
    );
    return rows[0].code;
  } finally {
    client.release();
  }
}

function signCertificate(data) {
  const secret = process.env.CERT_SIGN_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("CERT_SIGN_SECRET is not set or too short. Server misconfiguration.");
  }
  return crypto
    .createHmac("sha256", secret)
    .update(JSON.stringify(data))
    .digest("hex");
}

async function generateQR(productCode) {
  ensureDirs();
  const baseUrl  = process.env.PUBLIC_URL || process.env.FRONTEND_URL || "http://localhost:5173";
  const url      = `${baseUrl}/verify/${productCode}`;
  const filename = `qr_${productCode}.png`;
  const filepath = path.join(QRS, filename);

  await QRCode.toFile(filepath, url, {
    width: 320,
    margin: 2,
    color: { dark: C.darkGreen, light: C.white },
    errorCorrectionLevel: "M",
  });

  return { filepath, url, webPath: `/uploads/qrcodes/${filename}` };
}

async function generatePDF(product, cert, qrFilePath, blockchainRecord) {
  ensureDirs();
  return new Promise((resolve, reject) => {
    const filename = `cert_${product.product_code}_v${cert.version}.pdf`;
    const filepath = path.join(CERTS, filename);

    if (fs.existsSync(filepath)) {
      try { fs.unlinkSync(filepath); } catch (_) { /* ignore */ }
    }

    const doc = new PDFDocument({
      size: "A4",
      margin: 0,
      info: {
        Title:  `HalalChain Certificate — ${product.product_code}`,
        Author: "HalalChain Certification Authority",
      },
    });

    const writeStream = fs.createWriteStream(filepath);
    doc.pipe(writeStream);

    const W = doc.page.width;
    const H = doc.page.height;

    doc.rect(0, 0, W, H).fill("#F7FAF7");
    doc.rect(14, 14, W - 28, H - 28).stroke(C.gold).lineWidth(2);
    doc.rect(18, 18, W - 36, H - 36).stroke(C.gold).lineWidth(0.5);
    doc.rect(0, 0, W, 120).fill("#0D3B1E");
    doc.rect(0, 0, W, 5).fill(C.gold);
    doc.rect(0, 115, W, 5).fill(C.gold);

    doc.fontSize(26).font("Helvetica-Bold").fillColor(C.white)
       .text("HALALCHAIN", 0, 28, { width: W, align: "center" });
    doc.fontSize(9).font("Helvetica").fillColor(C.gold)
       .text("C E R T I F I C A T I O N   A U T H O R I T Y", 0, 62, { width: W, align: "center" });
    doc.fontSize(7.5).fillColor("#A5D6A7")
       .text(
         "Blockchain-Verified  \u2022  Tamper-Proof  \u2022  Academic Demo",
         0, 82, { width: W, align: "center" }
       );

    doc.rect(0, 122, W, 38).fill("#F5E6B0");
    doc.fontSize(15).font("Helvetica-Bold").fillColor("#0D3B1E")
       .text("CERTIFICATE OF HALAL VERIFICATION", 0, 133, { width: W, align: "center" });

    const pillW = 280, pillH = 30, pillX = (W - pillW) / 2, pillY = 174;
    doc.roundedRect(pillX, pillY, pillW, pillH, 15)
       .fillAndStroke("#0D3B1E", C.gold);
    doc.fillColor(C.gold)
       .fontSize(10).font("Helvetica-Bold")
       .text(`CERTIFICATE ID: ${product.product_code}`, pillX, pillY + 9, {
         width: pillW, align: "center",
       });

    const divY1 = 218;
    doc.moveTo(50, divY1).lineTo(240, divY1).stroke(C.gold).lineWidth(1);
    doc.circle(W / 2, divY1, 3).fill(C.gold);
    doc.moveTo(W - 240, divY1).lineTo(W - 50, divY1).stroke(C.gold).lineWidth(1);

    const cardX = 36, cardY = 230, cardW = W - 72;
    const hasQR  = qrFilePath && fs.existsSync(qrFilePath);
    const qrSize = 110;
    const qrColW = hasQR ? qrSize + 24 : 0;
    const textW  = cardW - qrColW;
    const cardH  = 252;

    doc.roundedRect(cardX, cardY, cardW, cardH, 10).fill(C.white);
    doc.roundedRect(cardX, cardY, cardW, cardH, 10).stroke("#C8E6C9").lineWidth(1);
    doc.roundedRect(cardX, cardY, cardW, 6, 3).fill("#2E7D32");

    doc.fontSize(16).font("Helvetica-Bold").fillColor("#1B5E20")
       .text(product.name.toUpperCase(), cardX + 18, cardY + 18, { width: textW - 28 });
    doc.fontSize(9.5).font("Helvetica").fillColor(C.textLight)
       .text(`${product.brand}  \u2022  ${product.category}`, cardX + 18, cardY + 42, {
         width: textW - 28,
       });
    doc.moveTo(cardX + 18, cardY + 60)
       .lineTo(cardX + textW - 10, cardY + 60)
       .stroke("#C8E6C9").lineWidth(0.8);

    const fields = [
      ["Manufacturer",       product.manufacturer],
      ["Country of Origin",  product.country_code === "ID" ? "Indonesia (ID)" : product.country_code],
      ["Certificate Version", `Version ${cert.version}`],
      ["Issued Date",
       new Date(cert.issued_at).toLocaleDateString("id-ID", {
         day: "2-digit", month: "long", year: "numeric",
       })],
      ["Expiry Date",
       new Date(cert.expired_at).toLocaleDateString("id-ID", {
         day: "2-digit", month: "long", year: "numeric",
       })],
      ["Status", "ACTIVE — HALAL CERTIFIED"],
    ];

    const labelX  = cardX + 18;
    const valueX  = cardX + 178;
    const rowH    = 28;
    let   fy      = cardY + 70;

    fields.forEach(([label, value], i) => {
      if (i % 2 === 0) {
        doc.rect(cardX + 8, fy - 3, textW - 16, rowH - 2).fill("#EEF7EE");
      }
      doc.fontSize(8).font("Helvetica").fillColor("#7B9E7B")
         .text(label.toUpperCase(), labelX, fy, { width: 150 });
      doc.fontSize(9.5).font("Helvetica-Bold")
         .fillColor(label === "Status" ? "#1B5E20" : C.textDark)
         .text(value, valueX, fy, { width: textW - valueX + cardX - 8 });
      fy += rowH;
    });

    if (hasQR) {
      const qrX = cardX + textW + 8;
      const qrY = cardY + 14;
      doc.rect(qrX, qrY, qrSize, 4).fill(C.gold);
      doc.image(qrFilePath, qrX, qrY + 8, { width: qrSize });
      doc.fontSize(7).font("Helvetica").fillColor(C.textLight)
         .text("Scan to verify", qrX, qrY + 8 + qrSize + 4, {
           width: qrSize, align: "center",
         });
    }

    const divY2 = cardY + cardH + 16;
    doc.moveTo(50, divY2).lineTo(240, divY2).stroke(C.gold).lineWidth(1);
    doc.circle(W / 2, divY2, 3).fill(C.gold);
    doc.moveTo(W - 240, divY2).lineTo(W - 50, divY2).stroke(C.gold).lineWidth(1);

    const bcY = divY2 + 12;
    const bcH = 72;
    doc.roundedRect(cardX, bcY, cardW, bcH, 8).fill("#E3F2FD");
    doc.roundedRect(cardX, bcY, cardW, bcH, 8).stroke("#90CAF9").lineWidth(0.8);
    doc.rect(cardX, bcY, 5, bcH).fill("#1565C0");

    doc.fontSize(8.5).font("Helvetica-Bold").fillColor("#0D47A1")
       .text("BLOCKCHAIN INTEGRITY RECORD", cardX + 14, bcY + 11);

    const hashDisplay = cert.cert_hash
      ? cert.cert_hash.substring(0, 32) + "..." + cert.cert_hash.slice(-8)
      : "N/A";

    doc.fontSize(7.5).font("Courier").fillColor("#333");
    if (blockchainRecord) {
      doc.text(`Hash    : ${hashDisplay}`,                                                   cardX + 14, bcY + 27);
      doc.text(`TxID    : ${blockchainRecord.txid}`,                                         cardX + 14, bcY + 38);
      doc.text(`Network : Ethereum (${blockchainRecord.network})   Block: #${blockchainRecord.block_number}`, cardX + 14, bcY + 49);
    } else {
      doc.text(`Hash    : ${hashDisplay}`,                                                   cardX + 14, bcY + 27);
      doc.text("Network : OFFLINE MODE",                                                     cardX + 14, bcY + 38);
      doc.text("Status  : Blockchain storage skipped (Offline)",                             cardX + 14, bcY + 49);
    }

    const compY = bcY + bcH + 18;
    const compH = 88;
    doc.roundedRect(cardX, compY, cardW, compH, 8).fill("#FFFDE7");
    doc.roundedRect(cardX, compY, cardW, compH, 8).stroke(C.gold).lineWidth(0.8);
    doc.rect(cardX, compY, 5, compH).fill("#C8A000");

    doc.fontSize(8.5).font("Helvetica-Bold").fillColor("#5D4037")
       .text("HALAL COMPLIANCE DECLARATION", cardX + 14, compY + 11);
    doc.fontSize(7.5).font("Helvetica").fillColor("#5D4037")
       .text(
         "This product has been evaluated and verified through the HalalChain digital " +
         "verification system. It is declared free from prohibited (haram) substances and " +
         "has been processed in accordance with applicable halal standards. " +
         "This certificate is tamper-evident and blockchain-anchored.",
         cardX + 14, compY + 27, { width: cardW - 28, lineGap: 2 }
       );

    const verY = compY + compH + 12;
    const verH = 36;
    doc.roundedRect(cardX, verY, cardW / 2 - 6, verH, 8).fill("#E8F5E9");
    doc.roundedRect(cardX, verY, cardW / 2 - 6, verH, 8).stroke("#C8E6C9").lineWidth(0.8);
    doc.fontSize(7).font("Helvetica-Bold").fillColor("#2E7D32")
       .text("VALIDITY PERIOD", cardX + 10, verY + 7);
    doc.fontSize(7.5).font("Helvetica").fillColor("#1B5E20")
       .text(
         `${new Date(cert.issued_at).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" })} — ` +
         `${new Date(cert.expired_at).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" })}`,
         cardX + 10, verY + 19
       );

    const ver2X = cardX + cardW / 2 + 6;
    const ver2W = cardW / 2 - 6;
    doc.roundedRect(ver2X, verY, ver2W, verH, 8).fill("#E3F2FD");
    doc.roundedRect(ver2X, verY, ver2W, verH, 8).stroke("#90CAF9").lineWidth(0.8);
    doc.fontSize(7).font("Helvetica-Bold").fillColor("#1565C0")
       .text("ONLINE VERIFICATION", ver2X + 10, verY + 7);
    doc.fontSize(7.5).font("Helvetica").fillColor("#0D47A1")
       .text(`Product Code: ${product.product_code}`, ver2X + 10, verY + 19);

    const footerY = H - 88;
    doc.rect(0, footerY, W, 88).fill("#0D3B1E");
    doc.rect(0, footerY, W, 4).fill(C.gold);

    const sig1X = 80,  sig2X = W - 210, sigLineY = footerY + 34;
    doc.moveTo(sig1X, sigLineY).lineTo(sig1X + 130, sigLineY).stroke(C.gold).lineWidth(0.8);
    doc.moveTo(sig2X, sigLineY).lineTo(sig2X + 130, sigLineY).stroke(C.gold).lineWidth(0.8);

    doc.fontSize(7.5).font("Helvetica").fillColor(C.gold)
       .text("Certification Officer", sig1X, sigLineY + 4, { width: 130, align: "center" })
       .text("HalalChain Authority", sig2X, sigLineY + 4, { width: 130, align: "center" });

    doc.fontSize(7.5).fillColor("#A5D6A7")
       .text(
         "This is NOT an official certificate from BPJPH or any government authority. " +
         "Produced for ACADEMIC DEMONSTRATION.",
         40, footerY + 52, { width: W - 80, align: "center" }
       );
    doc.fontSize(6.5).fillColor("#5A8A5A")
       .text(`Generated: ${new Date().toISOString()}`, 40, footerY + 69, {
         width: W - 80, align: "center",
       });

    const cornerDefs = [
      { cx: 20,     cy: 20,     dx: +16, dy: +16 },
      { cx: W - 20, cy: 20,     dx: -16, dy: +16 },
      { cx: 20,     cy: H - 20, dx: +16, dy: -16 },
      { cx: W - 20, cy: H - 20, dx: -16, dy: -16 },
    ];
    cornerDefs.forEach(({ cx, cy, dx, dy }) => {
      doc.moveTo(cx, cy).lineTo(cx + dx, cy).stroke(C.gold).lineWidth(1.5);
      doc.moveTo(cx, cy).lineTo(cx, cy + dy).stroke(C.gold).lineWidth(1.5);
    });

    doc.end();

    writeStream.on("finish", () => resolve(`/uploads/certificates/${filename}`));
    writeStream.on("error", reject);
    doc.on("error", reject);
  });
}

async function issueCertificate(product, issuerId, renewalOf = null, validityYears = null) {
  ensureDirs();

  if (!product.product_code) {
    product.product_code = await generateProductCode(product.country_code || "ID");
    await pool.query(
      "UPDATE products SET product_code = $1, updated_at = NOW() WHERE id = $2",
      [product.product_code, product.id]
    );
  }

  let cert;
  {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      await client.query(
        "UPDATE certifications SET is_active = FALSE WHERE product_id = $1 AND is_active = TRUE",
        [product.id]
      );

      // Remove old PDF + QR from disk before issuing new ones
      cleanupByCode(product.product_code);

      const { rows: vRows } = await client.query(
        "SELECT COUNT(*) AS cnt FROM certifications WHERE product_id = $1",
        [product.id]
      );
      const version = parseInt(vRows[0].cnt, 10) + 1;
      
      const issuedAt  = new Date();
      const expiredAt = new Date(issuedAt);
      const seconds = (validityYears && validityYears >= 1) ? parseInt(validityYears, 10) : (product.validity_years || 10);
      expiredAt.setTime(expiredAt.getTime() + seconds * 1000);

      //const issuedAt  = new Date();
      //const expiredAt = new Date(issuedAt);
      //const years = (validityYears && validityYears >= 1 && validityYears <= 5) ? parseInt(validityYears, 10) : (product.validity_years || 2);
      //expiredAt.setFullYear(expiredAt.getFullYear() + years);

      const certHash = blockchain.computeHash(
        product.product_code, product.manufacturer,
        issuedAt.toISOString(), expiredAt.toISOString()
      );
      const sig = signCertificate({
        certHash,
        productCode: product.product_code,
        productId:   product.id,
        version,
      });

      const { rows: cRows } = await client.query(
        `INSERT INTO certifications
           (product_id, product_code, version, issued_at, expired_at,
            issued_by, is_active, cert_hash, digital_sig, renewal_of)
         VALUES ($1,$2,$3,$4,$5,$6,TRUE,$7,$8,$9)
         RETURNING *`,
        [product.id, product.product_code, version, issuedAt, expiredAt,
         issuerId, certHash, sig, renewalOf]
      );

      await client.query("COMMIT");
      cert = cRows[0];
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  }

  let qr;
  try {
    qr = await generateQR(product.product_code);
    await pool.query(
      "UPDATE certifications SET qr_path = $1 WHERE id = $2",
      [qr.webPath, cert.id]
    );
  } catch (qrErr) {
    process.stderr.write(`[Certificate] QR generation failed: ${qrErr.message}\n`);
    throw new Error(`QR code generation failed: ${qrErr.message}`);
  }

  let blockchainRecord = null;
  if (process.env.BLOCKCHAIN_OFFLINE !== "true") {
    try {
      const bc = await blockchain.storeHash(
        product.product_code, product.manufacturer,
        cert.issued_at.toISOString(), cert.expired_at.toISOString()
      );
      const { rows: brRows } = await pool.query(
        `INSERT INTO blockchain_records
           (certification_id, product_code, hash_hex, txid, block_number,
            contract_address, network, gas_used)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         RETURNING *`,
        [
          cert.id, product.product_code, bc.hash, bc.txid,
          bc.blockNumber,
          process.env.CONTRACT_ADDRESS || "unknown",
          process.env.BLOCKCHAIN_NETWORK || "sepolia",
          bc.gasUsed,
        ]
      );
      blockchainRecord = brRows[0];
    } catch (bcErr) {
      process.stderr.write(`[Certificate] Blockchain store failed (falling back to offline): ${bcErr.message}\n`);
      blockchainRecord = null;
    }
  } else {
    process.stdout.write("[Certificate] Skipping blockchain storage (Offline Mode)\n");
  }

  let pdfPath;
  try {
    pdfPath = await generatePDF(product, cert, qr.filepath, blockchainRecord);
    await pool.query(
      "UPDATE certifications SET pdf_path = $1 WHERE id = $2",
      [pdfPath, cert.id]
    );
  } catch (pdfErr) {
    process.stderr.write(`[Certificate] PDF generation failed: ${pdfErr.message}\n`);
    throw new Error(`PDF generation failed: ${pdfErr.message}`);
  }

  return {
    cert: {
      ...cert,
      qr_path:  qr.webPath,
      pdf_path: pdfPath,
    },
    blockchain: blockchainRecord,
    qrUrl:      qr.url,
  };
}

module.exports = { issueCertificate, generateProductCode, _generatePDF: generatePDF }; 