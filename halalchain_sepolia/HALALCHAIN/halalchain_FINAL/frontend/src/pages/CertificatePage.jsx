import { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import BackButton from "../components/BackButton";
import Navbar from "../components/Navbar";
import { certAPI } from "../utils/api";
import { formatDate, getCategoryLabel } from "../utils/ui";

export default function CertificatePage() {
  const { productCode } = useParams();

  const [cert, setCert] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [bcResult, setBcResult] = useState(null);
  const [bcLoading, setBcLoading] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);

  useEffect(() => {
    certAPI.get(productCode)
      .then(({ data }) => setCert(data.data))
      .catch((err) => setError(err.response?.data?.message || "Certificate not found."))
      .finally(() => setLoading(false));
  }, [productCode]);

  const verifyBlockchain = async () => {
    setBcLoading(true);
    setBcResult(null);

    try {
      const { data } = await certAPI.verifyBlockchain(productCode);
      setBcResult(data.data);
    } catch (err) {
      setBcResult({ result: "ERROR", error: err.response?.data?.message || "Request failed." });
    } finally {
      setBcLoading(false);
    }
  };

  const downloadPDF = async () => {
    setPdfLoading(true);
    try {
      const { data } = await certAPI.downloadPDF(productCode);
      const url = URL.createObjectURL(new Blob([data], { type: "application/pdf" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `halal_cert_${productCode}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      alert("PDF not available. It may still be generating.");
    } finally {
      setPdfLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Navbar />
        <div className="flex items-center justify-center py-32 text-gray-400">Loading...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Navbar />
        <div className="max-w-2xl mx-auto px-4 py-10">
          <BackButton fallback="/products" label="Back" className="text-sm text-gray-500 hover:text-gray-700 mb-4" />
          <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-sm">{error}</div>
        </div>
      </div>
    );
  }

  const isExpired = cert?.expired_at && new Date(cert.expired_at) < new Date();

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="max-w-3xl mx-auto px-4 py-6">
        <BackButton fallback="/products" label="Back" className="text-sm text-gray-500 hover:text-gray-700 mb-4" />

        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden mb-4">
          <div className="bg-green-900 text-white px-6 py-5">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-lg font-bold">HALAL CERTIFICATION</h1>
                <p className="text-green-300 text-xs mt-0.5">Blockchain-Verified · Academic Demo</p>
              </div>
              <div className="text-right text-xs text-green-300">
                <p>Version {cert.version}</p>
                <p className="mt-0.5 font-mono">{productCode}</p>
              </div>
            </div>
          </div>

          <div className="px-6 py-5 grid grid-cols-2 md:grid-cols-3 gap-x-6 gap-y-4 text-sm">
            {[
              ["Product Name", cert.product_name],
              ["Brand", cert.brand],
              ["Category", getCategoryLabel(cert.category)],
              ["Manufacturer", cert.manufacturer],
              ["Country", cert.country_code],
              ["Product Code", productCode],
              ["Issued", formatDate(cert.issued_at, { day: "2-digit", month: "long", year: "numeric" })],
              ["Expires", formatDate(cert.expired_at, { day: "2-digit", month: "long", year: "numeric" })],
            ].map(([label, value]) => (
              <div key={label}>
                <p className="text-xs text-gray-500">{label}</p>
                <p className={`font-medium mt-0.5 ${label === "Expires" && isExpired ? "text-red-600" : "text-gray-900"}`}>{value}</p>
              </div>
            ))}
          </div>

          {isExpired && (
            <div className="mx-6 mb-4 bg-red-50 border border-red-200 rounded-lg px-4 py-2 text-sm text-red-700">
              This certificate has expired.
            </div>
          )}

          <div className="px-6 pb-5 border-t border-gray-100 pt-4">
            <p className="text-xs text-gray-500 mb-1">SHA-256 Data Hash</p>
            <p className="font-mono text-xs text-gray-700 break-all bg-gray-50 px-3 py-2 rounded-lg">{cert.cert_hash}</p>
          </div>

          <div className="px-6 pb-5 flex flex-wrap gap-3">
            <button
              onClick={downloadPDF}
              disabled={pdfLoading}
              className="bg-green-800 hover:bg-green-700 text-white text-sm px-4 py-2 rounded-lg disabled:opacity-60"
            >
              {pdfLoading ? "Preparing..." : "Download PDF"}
            </button>
            <button
              onClick={verifyBlockchain}
              disabled={bcLoading}
              className="border border-gray-200 hover:bg-gray-50 text-sm px-4 py-2 rounded-lg disabled:opacity-60"
            >
              {bcLoading ? "Verifying..." : "Verify on Blockchain"}
            </button>
            <a
              href={`/verify/${productCode}`}
              target="_blank"
              rel="noreferrer"
              className="border border-gray-200 hover:bg-gray-50 text-sm px-4 py-2 rounded-lg"
            >
              Public Page
            </a>
          </div>
        </div>

        {bcResult && (
          <div
            className={`rounded-xl border p-5 mb-4 ${
              bcResult.result === "VALID"
                ? "bg-green-50 border-green-200"
                : bcResult.result === "TAMPERED"
                  ? "bg-red-50 border-red-200"
                  : "bg-yellow-50 border-yellow-200"
            }`}
          >
            <div className="flex items-center gap-2 mb-3">
              <span className="text-xl">
                {bcResult.result === "VALID" ? "VALID" : bcResult.result === "TAMPERED" ? "TAMPERED" : "WARNING"}
              </span>
              <span
                className={`font-bold text-lg ${
                  bcResult.result === "VALID"
                    ? "text-green-800"
                    : bcResult.result === "TAMPERED"
                      ? "text-red-800"
                      : "text-yellow-800"
                }`}
              >
                {bcResult.result}
              </span>
            </div>

            {bcResult.localHash && (
              <div className="space-y-2 text-xs">
                <p className="font-medium text-gray-700">Hash Comparison</p>
                <div className="flex gap-2 items-start">
                  <span className="text-gray-500 w-28 shrink-0">Computed locally:</span>
                  <code className="bg-blue-50 text-blue-800 px-2 py-1 rounded break-all flex-1">{bcResult.localHash}</code>
                </div>
                <div className="flex gap-2 items-start">
                  <span className="text-gray-500 w-28 shrink-0">On blockchain:</span>
                  <code className={`px-2 py-1 rounded break-all flex-1 ${bcResult.result === "VALID" ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"}`}>
                    {bcResult.onChain ? bcResult.localHash : "NOT FOUND ON CHAIN"}
                  </code>
                </div>
                <p className={`font-medium mt-1 ${bcResult.result === "VALID" ? "text-green-700" : "text-red-700"}`}>
                  {bcResult.result === "VALID" ? "Hashes match - data integrity confirmed" : "Hash mismatch - data may have been tampered with"}
                </p>
              </div>
            )}

            {bcResult.error && <p className="text-sm text-yellow-800 mt-1">{bcResult.error}</p>}
          </div>
        )}

        {cert.txid && (
          <div className="bg-white rounded-xl border border-gray-200 p-5">
            <h3 className="font-semibold text-gray-900 mb-3 text-sm">On-Chain Record</h3>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
              <div>
                <dt className="text-gray-500">Network</dt>
                <dd className="font-medium mt-0.5 capitalize">{cert.network}</dd>
              </div>
              <div>
                <dt className="text-gray-500">Block</dt>
                <dd className="font-medium mt-0.5">#{cert.block_number}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-gray-500">Transaction ID</dt>
                <dd className="font-mono mt-0.5 break-all text-gray-700">{cert.txid}</dd>
              </div>
              <div className="col-span-2 pt-1">
                <a
                  href={`https://sepolia.etherscan.io/tx/${cert.txid}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-blue-600 hover:text-blue-800 font-medium text-xs border border-blue-200 px-3 py-1.5 rounded-lg hover:bg-blue-50 transition-colors"
                >
                  View on Sepolia Etherscan
                </a>
              </div>
            </dl>
          </div>
        )}

        <div className="mt-4 bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs text-amber-800">
          <strong>Disclaimer:</strong> This is not an official certificate from BPJPH or any recognized certification authority. This page is part of an academic demonstration project only.
        </div>
      </div>
    </div>
  );
}
