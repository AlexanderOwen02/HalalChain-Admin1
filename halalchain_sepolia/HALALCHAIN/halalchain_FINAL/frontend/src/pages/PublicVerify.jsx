import { useState, useEffect } from "react";
import { useParams } from "react-router-dom";
import BackButton from "../components/BackButton";
import { publicAPI } from "../utils/api";
import { formatDate, formatDateTime } from "../utils/ui";

const BACKEND = import.meta.env.VITE_BACKEND_URL || "http://localhost:5000";

const RESULT_UI = {
  VALID: { icon: "VALID", label: "VALID - Halal Certified", bg: "from-green-700 to-green-600" },
  EXPIRED: { icon: "EXPIRED", label: "EXPIRED - Certificate Expired", bg: "from-red-700 to-red-600" },
  TAMPERED: { icon: "WARNING", label: "TAMPERED - Integrity Mismatch", bg: "from-red-800 to-red-700" },
  PENDING: { icon: "PENDING", label: "PENDING - Awaiting Review", bg: "from-amber-600 to-amber-500" },
  UNDER_REVIEW: { icon: "REVIEWING", label: "UNDER REVIEW", bg: "from-blue-700 to-blue-600" },
  REJECTED: { icon: "REJECTED", label: "REJECTED", bg: "from-gray-600 to-gray-500" },
  NOT_FOUND: { icon: "NOT FOUND", label: "NOT FOUND", bg: "from-gray-700 to-gray-600" },
  BLOCKCHAIN_UNAVAILABLE: { icon: "UNAVAILABLE", label: "BLOCKCHAIN UNAVAILABLE", bg: "from-amber-700 to-amber-600" },
};

export default function PublicVerify() {
  const { productCode: paramCode } = useParams();
  const [code, setCode] = useState(paramCode || "");
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(Boolean(paramCode));
  const [error, setError] = useState("");

  useEffect(() => {
    if (paramCode) doVerify(paramCode);
  }, [paramCode]);

  const doVerify = async (nextCode) => {
    const target = (nextCode || code).trim().toUpperCase();
    if (!target) return;

    setLoading(true);
    setError("");
    setResult(null);
    setHistory([]);

    try {
      const { data } = await publicAPI.verify(target);
      setResult(data);

      const { data: historyResponse } = await publicAPI.history(target);
      setHistory(historyResponse.data || []);
    } catch (err) {
      setError(err.response?.data?.message || "Verification failed.");
    } finally {
      setLoading(false);
    }
  };

  const ui = result ? (RESULT_UI[result.verificationResult] || RESULT_UI.NOT_FOUND) : null;

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-gradient-to-br from-green-900 to-green-700 text-white px-4 py-10 text-center relative overflow-hidden">
        <div className="absolute inset-0 opacity-10 bg-[radial-gradient(circle_at_50%_120%,#ffffff,transparent)]" />
        <div className="relative">
          <BackButton
            fallback="/"
            label="Back"
            className="text-green-300 hover:text-white text-xs font-medium mb-4"
            iconClassName="text-current"
          />
          <h1 className="text-2xl font-bold tracking-tight">HalalChain Verification</h1>
          <p className="text-green-300 text-sm mt-1.5">Blockchain-backed product integrity check</p>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 py-6 space-y-5">
        <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm">
          <p className="text-sm font-semibold text-gray-700 mb-3">Enter Product Certificate ID</p>
          <div className="flex gap-2">
            <input
              type="text"
              value={code}
              onChange={(event) => setCode(event.target.value.toUpperCase())}
              onKeyDown={(event) => event.key === "Enter" && doVerify()}
              placeholder="e.g. HL-2026-000001"
              className="flex-1 border border-gray-200 rounded-xl px-4 py-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-green-700"
            />
            <button
              onClick={() => doVerify()}
              disabled={loading || !code.trim()}
              className="bg-green-800 hover:bg-green-700 text-white px-5 py-2.5 rounded-xl text-sm font-semibold disabled:opacity-50 flex items-center gap-2"
            >
              {loading ? (
                <>
                  <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Checking...
                </>
              ) : (
                "Verify"
              )}
            </button>
          </div>
          <p className="text-xs text-gray-400 mt-2">Product IDs follow the format HL-YYYY-NNNNNN.</p>
        </div>

        {error && <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-4 text-sm">{error}</div>}

        {result && ui && (
          <div className="space-y-4">
            <div className={`bg-gradient-to-r ${ui.bg} rounded-2xl p-6 text-white shadow-lg`}>
              <div className="flex items-center gap-4">
                <span className="text-5xl">{ui.icon}</span>
                <div>
                  <p className="font-bold text-xl">{ui.label}</p>
                  <p className="text-white/70 text-sm mt-0.5">Verified at {formatDateTime(result.verifiedAt)}</p>
                </div>
              </div>
              {result.product?.productCode && (
                <div className="mt-4 bg-white/15 rounded-xl px-4 py-2 inline-block">
                  <code className="text-sm font-bold tracking-wider">{result.product.productCode}</code>
                </div>
              )}
            </div>

            {result.product && (
              <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm">
                <h3 className="font-bold text-gray-900 mb-4 flex items-center gap-2">
                  <span className="w-1 h-5 bg-green-700 rounded-full" />
                  Product Information
                </h3>
                <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
                  {[
                    ["Name", result.product.name],
                    ["Brand", result.product.brand],
                    ["Category", result.product.category],
                    ["Manufacturer", result.product.manufacturer],
                    ["Country", result.product.countryCode],
                    ["Status", result.product.status],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt className="text-xs text-gray-400 font-medium uppercase tracking-wide">{label}</dt>
                      <dd className={`font-semibold mt-0.5 ${label === "Status" ? "text-green-700 capitalize" : "text-gray-900"}`}>
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}

            {result.certification && (
              <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm">
                <h3 className="font-bold text-gray-900 mb-4 flex items-center gap-2">
                  <span className="w-1 h-5 bg-green-700 rounded-full" />
                  Certification Details
                </h3>
                <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm mb-4">
                  <div>
                    <dt className="text-xs text-gray-400 font-medium uppercase tracking-wide">Version</dt>
                    <dd className="font-semibold mt-0.5">v{result.certification.version}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-400 font-medium uppercase tracking-wide">Issued</dt>
                    <dd className="font-semibold mt-0.5">
                      {formatDate(result.certification.issuedAt, { day: "2-digit", month: "long", year: "numeric" })}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-400 font-medium uppercase tracking-wide">Expires</dt>
                    <dd className={`font-semibold mt-0.5 ${result.certification.isExpired ? "text-red-600" : "text-gray-900"}`}>
                      {formatDate(result.certification.expiredAt, { day: "2-digit", month: "long", year: "numeric" })}
                      {result.certification.isExpired && " [Expired]"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-400 font-medium uppercase tracking-wide">Integrity</dt>
                    <dd className="font-semibold mt-0.5">
                      {result.verificationResult === "VALID" ? (
                        <span className="text-green-700">Verified</span>
                      ) : (
                        <span className="text-red-600">Invalid</span>
                      )}
                    </dd>
                  </div>
                </dl>

                <div className="bg-gray-50 rounded-xl px-3 py-2 mb-4">
                  <p className="text-xs text-gray-500 mb-1 font-medium">SHA-256 Certificate Hash</p>
                  <code className="text-xs text-gray-700 break-all font-mono">{result.certification.certHash}</code>
                </div>

                <div className="flex gap-3 flex-wrap">
                  {result.certification.certificateUrl && (
                    <a
                      href={result.certification.certificateUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex-1 flex items-center justify-center gap-2 bg-green-800 hover:bg-green-700 text-white py-2.5 rounded-xl text-sm font-semibold"
                    >
                      Download Certificate (PDF)
                    </a>
                  )}
                  {result.certification.qrCodeUrl && (
                    <a
                      href={result.certification.qrCodeUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center justify-center gap-2 border border-green-200 text-green-700 hover:bg-green-50 px-4 py-2.5 rounded-xl text-sm font-semibold"
                    >
                      QR Code
                    </a>
                  )}
                </div>
              </div>
            )}

            {result.blockchain && (
              <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-bold text-gray-900 flex items-center gap-2">
                    <span className="w-1 h-5 bg-blue-600 rounded-full" />
                    Blockchain Record
                  </h3>
                  <span
                    className={`text-xs px-2.5 py-1 rounded-full font-semibold border ${
                      result.blockchain.result === "VALID"
                        ? "bg-green-50 text-green-700 border-green-200"
                        : result.blockchain.result === "TAMPERED"
                          ? "bg-red-50 text-red-700 border-red-200"
                          : "bg-amber-50 text-amber-700 border-amber-200"
                    }`}
                  >
                    {result.blockchain.result || "-"}
                  </span>
                </div>

                {result.blockchain.localHash && (
                  <div className="space-y-2 text-xs mb-4">
                    <div className="flex gap-2 items-start">
                      <span className="text-gray-400 w-20 shrink-0 pt-1">Computed</span>
                      <code className="bg-blue-50 text-blue-800 px-2 py-1.5 rounded-lg break-all flex-1">
                        {result.blockchain.localHash}
                      </code>
                    </div>
                    <div className="flex gap-2 items-start">
                      <span className="text-gray-400 w-20 shrink-0 pt-1">On-chain</span>
                      <code
                        className={`px-2 py-1.5 rounded-lg break-all flex-1 ${
                          result.blockchain.result === "VALID" ? "bg-green-50 text-green-800" : "bg-red-50 text-red-800"
                        }`}
                      >
                        {result.blockchain.onChain ? result.blockchain.localHash : "NOT FOUND"}
                      </code>
                    </div>
                    <p className={`font-semibold pt-1 ${result.blockchain.result === "VALID" ? "text-green-700" : "text-red-600"}`}>
                      {result.blockchain.result === "VALID"
                        ? "Hashes match - data integrity confirmed"
                        : "Hash not found on blockchain"}
                    </p>
                  </div>
                )}

                {result.blockchain.txid && (
                  <dl className="grid grid-cols-2 gap-3 text-xs border-t border-gray-100 pt-3">
                    <div>
                      <dt className="text-gray-400">Network</dt>
                      <dd className="font-semibold capitalize mt-0.5">{result.blockchain.network}</dd>
                    </div>
                    <div>
                      <dt className="text-gray-400">Block</dt>
                      <dd className="font-semibold mt-0.5">#{result.blockchain.blockNumber}</dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-gray-400">Transaction ID</dt>
                      <dd className="font-mono break-all text-gray-700 mt-0.5">{result.blockchain.txid}</dd>
                    </div>
                    <div className="col-span-2 pt-1">
                      <a
                        href={`https://sepolia.etherscan.io/tx/${result.blockchain.txid}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-blue-600 hover:text-blue-800 font-medium text-xs border border-blue-200 px-3 py-1.5 rounded-lg hover:bg-blue-50 transition-colors"
                      >
                        View on Sepolia Etherscan
                      </a>
                    </div>
                  </dl>
                )}
              </div>
            )}

            {history.length > 1 && (
              <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm">
                <h3 className="font-bold text-gray-900 mb-3 flex items-center gap-2">
                  <span className="w-1 h-5 bg-purple-600 rounded-full" />
                  Certification History
                </h3>
                <div className="space-y-2">
                  {history.map((entry) => (
                    <div
                      key={entry.version}
                      className={`flex items-center justify-between text-xs p-3 rounded-xl ${entry.is_active ? "bg-green-50 border border-green-200" : "bg-gray-50"}`}
                    >
                      <div>
                        <span className="font-bold">Version {entry.version}</span>
                        {entry.is_active && <span className="ml-2 bg-green-200 text-green-800 px-1.5 py-0.5 rounded-full text-xs">Active</span>}
                        <p className="text-gray-500 mt-0.5">
                          {formatDate(entry.issued_at)} - {formatDate(entry.expired_at)}
                        </p>
                      </div>
                      {entry.pdf_path && (
                        <a href={`${BACKEND}${entry.pdf_path}`} target="_blank" rel="noreferrer" className="text-green-700 hover:underline font-medium">
                          PDF
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs text-amber-800">
              <strong>Disclaimer:</strong> {result.disclaimer}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
