import { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import BackButton from "../components/BackButton";
import Navbar from "../components/Navbar";
import StatusBadge from "../components/StatusBadge";
import { productAPI } from "../utils/api";
import { useAuth } from "../context/AuthContext";
import { formatDate, formatDateTime, getCategoryLabel } from "../utils/ui";

const BACKEND = import.meta.env.VITE_BACKEND_URL || "http://localhost:5000";

function InfoRow({ label, value }) {
  if (!value) return null;

  return (
    <div>
      <dt className="text-xs text-gray-400 font-medium uppercase tracking-wide">{label}</dt>
      <dd className="font-semibold text-gray-900 mt-0.5 text-sm">{value}</dd>
    </div>
  );
}

export default function ProductDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionBusy, setActionBusy] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = (message, type = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const load = () => {
    setLoading(true);
    productAPI.get(id)
      .then(({ data }) => setProduct(data.data))
      .catch((err) => setError(err.response?.data?.message || err.response?.data?.error || "Failed to load product."))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [id]);

  const handleRenew = async () => {
    if (!confirm("Submit a renewal request for this product?")) return;

    setActionBusy(true);
    try {
      await productAPI.renew(product.id);
      load();
      showToast("Renewal submitted. Awaiting admin review.");
    } catch (err) {
      showToast(err.response?.data?.message || "Renewal failed.", "error");
    } finally {
      setActionBusy(false);
    }
  };

  const handleResubmit = () => {
    navigate(`/products/${product.id}/resubmit`);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50">
        <Navbar />
        <div className="flex items-center justify-center py-32">
          <div className="w-8 h-8 border-[3px] border-green-700 border-t-transparent rounded-full animate-spin" />
        </div>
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

  const activeCertificate = product.certifications?.find((certification) => certification.is_active);
  const isOwner = user?.id === product.user_id || user?.role === "admin";
  const isAdmin = user?.role === "admin";

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />

      {toast && (
        <div className={`fixed top-4 right-4 z-50 px-4 py-3 rounded-xl shadow-lg text-sm font-medium max-w-sm ${
          toast.type === "success" ? "bg-green-800 text-white" : "bg-red-600 text-white"
        }`}>
          {toast.message}
        </div>
      )}

      <div className="max-w-4xl mx-auto px-4 py-6">
        <BackButton fallback="/products" label="Back" className="text-sm text-gray-500 hover:text-gray-700 mb-5" />

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="md:col-span-2 bg-white rounded-2xl border border-gray-100 overflow-hidden shadow-sm">
            {product.status === "active" && <div className="h-1 bg-gradient-to-r from-green-700 to-emerald-400" />}
            {product.status === "rejected" && <div className="h-1 bg-gradient-to-r from-red-600 to-red-400" />}
            {product.status === "pending" && <div className="h-1 bg-gradient-to-r from-amber-500 to-amber-300" />}

            <div className="p-6">
              <div className="flex items-start justify-between mb-5 gap-3">
                <div className="min-w-0">
                  <h1 className="text-xl font-bold text-gray-900">{product.name}</h1>
                  <p className="text-sm text-gray-400 mt-0.5">{product.brand}</p>
                  {product.product_code && (
                    <code className="mt-2 inline-block text-xs bg-green-50 text-green-800 px-2.5 py-1 rounded-lg font-mono font-semibold border border-green-100">
                      {product.product_code}
                    </code>
                  )}
                </div>
                <StatusBadge status={product.status} size="lg" />
              </div>

              <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
                <InfoRow label="Category" value={getCategoryLabel(product.category)} />
                <InfoRow label="Manufacturer" value={product.manufacturer} />
                <InfoRow label="Country" value={product.country_code} />
                <InfoRow label="Submitted By" value={product.user_name} />
                <InfoRow label="Submitted At" value={formatDate(product.submitted_at, { day: "2-digit", month: "long", year: "numeric" })} />
                {product.reviewer_name && <InfoRow label="Reviewed By" value={product.reviewer_name} />}
                {product.reviewed_at && <InfoRow label="Reviewed At" value={formatDate(product.reviewed_at, { day: "2-digit", month: "long", year: "numeric" })} />}
              </dl>

              {product.description && (
                <div className="mt-5 pt-5 border-t border-gray-100">
                  <p className="text-xs text-gray-400 font-medium uppercase tracking-wide mb-1.5">Description</p>
                  <p className="text-sm text-gray-700 leading-relaxed">{product.description}</p>
                </div>
              )}

              {product.ingredients && (
                <div className="mt-4">
                  <p className="text-xs text-gray-400 font-medium uppercase tracking-wide mb-1.5">Ingredients</p>
                  <p className="text-sm text-gray-700 leading-relaxed">{product.ingredients}</p>
                </div>
              )}

              {product.rejection_note && (
                <div className="mt-5 bg-red-50 border border-red-200 rounded-xl p-3.5">
                  <p className="text-xs font-bold text-red-700 mb-1">Rejection Reason</p>
                  <p className="text-sm text-red-700">{product.rejection_note}</p>
                </div>
              )}
            </div>
          </div>

          <div className="space-y-4">
            {activeCertificate && (
              <div className="bg-white rounded-2xl border border-green-200 overflow-hidden shadow-sm">
                <div className="bg-green-900 px-4 py-3">
                  <p className="text-white text-xs font-bold uppercase tracking-wide">Active Certificate</p>
                </div>
                <div className="p-4 space-y-3 text-sm">
                  <div>
                    <p className="text-xs text-gray-400 font-medium">Version</p>
                    <p className="font-bold text-gray-900 mt-0.5">v{activeCertificate.version}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-400 font-medium">Issued</p>
                    <p className="font-bold text-gray-900 mt-0.5">
                      {formatDate(activeCertificate.issued_at, { day: "2-digit", month: "long", year: "numeric" })}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-400 font-medium">Expires</p>
                    <p className={`font-bold mt-0.5 ${new Date(activeCertificate.expired_at) < new Date() ? "text-red-600" : "text-gray-900"}`}>
                      {formatDate(activeCertificate.expired_at, { day: "2-digit", month: "long", year: "numeric" })}
                    </p>
                  </div>
                  {activeCertificate.cert_hash && (
                    <div>
                      <p className="text-xs text-gray-400 font-medium">Blockchain Hash</p>
                      <p className="font-mono text-xs text-gray-600 mt-0.5 break-all">{activeCertificate.cert_hash.slice(0, 18)}...</p>
                    </div>
                  )}
                </div>

                <div className="px-4 pb-4 space-y-2">
                  {activeCertificate.pdf_path && (
                    product.status === "active" ? (
                      <a
                        href={`${BACKEND}${activeCertificate.pdf_path}`}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center justify-center gap-2 w-full bg-green-900 hover:bg-green-800 text-white py-2.5 rounded-xl text-sm font-semibold transition-colors"
                      >
                        View Certificate PDF
                      </a>
                    ) : (
                      <span
                        title="Certificate not available because this product is not active."
                        className="flex items-center justify-center gap-2 w-full bg-gray-100 text-gray-400 py-2.5 rounded-xl text-sm font-semibold cursor-not-allowed select-none"
                      >
                        View Certificate PDF
                      </span>
                    )
                  )}

                  {activeCertificate.qr_path && (
                    product.status === "active" ? (
                      <a
                        href={`${BACKEND}${activeCertificate.qr_path}`}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center justify-center gap-2 w-full border border-green-200 text-green-700 hover:bg-green-50 py-2.5 rounded-xl text-sm font-semibold transition-colors"
                      >
                        Download QR Code
                      </a>
                    ) : (
                      <span
                        title="QR code not available because this product is not active."
                        className="flex items-center justify-center gap-2 w-full border border-gray-100 text-gray-300 py-2.5 rounded-xl text-sm font-semibold cursor-not-allowed select-none"
                      >
                        Download QR Code
                      </span>
                    )
                  )}

                  {product.product_code && (
                    <Link
                      to={`/verify/${product.product_code}`}
                      className="flex items-center justify-center gap-2 w-full border border-gray-200 text-gray-600 hover:bg-gray-50 py-2.5 rounded-xl text-sm font-medium transition-colors"
                    >
                      Public Verify Page
                    </Link>
                  )}
                </div>
              </div>
            )}

            {isOwner && !isAdmin && (product.status === "expired" || product.status === "rejected") && (
              <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm">
                <p className="text-xs font-bold text-gray-400 uppercase tracking-wide mb-3">Actions</p>
                {product.status === "expired" && (
                  <button
                    onClick={handleRenew}
                    disabled={actionBusy}
                    className="w-full bg-amber-600 hover:bg-amber-500 text-white py-2.5 rounded-xl text-sm font-semibold disabled:opacity-60 transition-colors"
                  >
                    {actionBusy ? "Processing..." : "Renew Certificate"}
                  </button>
                )}
                {product.status === "rejected" && (
                  <button
                    onClick={handleResubmit}
                    disabled={actionBusy}
                    className="w-full bg-blue-700 hover:bg-blue-600 text-white py-2.5 rounded-xl text-sm font-semibold disabled:opacity-60 transition-colors"
                  >
                    {actionBusy ? "Processing..." : "Resubmit Product"}
                  </button>
                )}
              </div>
            )}

            {product.certifications?.length > 1 && (
              <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm">
                <p className="text-xs font-bold text-gray-400 uppercase tracking-wide mb-3">Certificate History</p>
                <div className="space-y-2">
                  {product.certifications.map((certification) => (
                    <div key={certification.id} className={`text-xs rounded-xl p-2.5 ${certification.is_active ? "bg-green-50 border border-green-100" : "bg-gray-50"}`}>
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-gray-700">v{certification.version}</span>
                        {certification.is_active && <span className="text-green-700 font-medium">Active</span>}
                      </div>
                      <p className="text-gray-400 mt-0.5">
                        {formatDate(certification.issued_at)} - {formatDate(certification.expired_at)}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {product.audit_trail?.length > 0 && (
              <div className="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm">
                <p className="text-xs font-bold text-gray-400 uppercase tracking-wide mb-3">Audit Trail</p>
                <div className="space-y-2.5">
                  {product.audit_trail.slice(0, 8).map((log) => (
                    <div key={log.id} className="text-xs flex gap-2">
                      <span className="text-green-400 shrink-0 mt-0.5 font-bold">•</span>
                      <div>
                        <span className="font-semibold text-gray-800 capitalize">{log.action.replace(/_/g, " ")}</span>
                        {log.actor_name && <span className="text-gray-400"> by {log.actor_name}</span>}
                        <p className="text-gray-400">{formatDateTime(log.created_at)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
