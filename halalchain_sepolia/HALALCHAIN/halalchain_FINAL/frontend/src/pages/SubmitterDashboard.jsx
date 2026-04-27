import { useState, useEffect, useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import Navbar from "../components/Navbar";
import StatusBadge from "../components/StatusBadge";
import { productAPI, reportAPI } from "../utils/api";
import { useAuth } from "../context/AuthContext";
import { CATEGORY_OPTIONS, formatDate, getCategoryLabel } from "../utils/ui";

const VALIDITY_OPTIONS = [
  { label: "10s", value: 0 },
  { label: "2yr", value: 2 },
  { label: "3yr", value: 3 },
  { label: "4yr", value: 4 },
  { label: "5yr", value: 5 },
];

const EMPTY_FORM = {
  name: "",
  brand: "",
  category: "",
  manufacturer: "",
  description: "",
  ingredients: "",
  country_code: "ID",
  validity_years: 2,
};

function StatCard({ label, value, color }) {
  return (
    <div className={`bg-white rounded-2xl border border-gray-100 p-4 shadow-sm border-l-4 ${color}`}>
      <p className="text-xs text-gray-400 font-medium uppercase tracking-wide">{label}</p>
      <p className="text-2xl font-bold text-gray-900 mt-1">{value}</p>
    </div>
  );
}

export default function SubmitterDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formErr, setFormErr] = useState("");
  const [toast, setToast] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [search, setSearch] = useState("");

  const [reportModal, setReportModal] = useState(false);
  const [reportProduct, setReportProduct] = useState(null);
  const [reportMessage, setReportMessage] = useState("");
  const [reportErr, setReportErr] = useState("");
  const [reportLoading, setReportLoading] = useState(false);

  const [activeTab, setActiveTab] = useState("products");
  const [myReports, setMyReports] = useState([]);
  const [reportsLoading, setReportsLoading] = useState(false);

  const showToast = useCallback((message, type = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await productAPI.list({ limit: 50 });
      setProducts(data.data);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadReports = useCallback(async () => {
    setReportsLoading(true);
    try {
      const { data } = await reportAPI.list({ limit: 50 });
      setMyReports(data.data);
    } catch {
      setMyReports([]);
    } finally {
      setReportsLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (activeTab === "reports") loadReports();
  }, [activeTab, loadReports]);

  useEffect(() => {
    const toastMessage = location.state?.toast;
    if (!toastMessage) return;

    showToast(toastMessage);
    navigate(location.pathname, { replace: true, state: {} });
  }, [location.pathname, location.state, navigate, showToast]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!form.name || !form.brand || !form.category || !form.manufacturer) {
      setFormErr("Name, brand, category, and manufacturer are required.");
      return;
    }

    setSubmitting(true);
    setFormErr("");

    try {
      await productAPI.create(form);
      showToast("Product submitted successfully.");
      setForm(EMPTY_FORM);
      setShowForm(false);
      load();
    } catch (err) {
      setFormErr(err.response?.data?.message || "Submission failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResubmit = (product) => {
    navigate(`/products/${product.id}/resubmit`);
  };

  const handleRenew = (product) => {
    navigate(`/products/${product.id}/renew`);
  };

  const submitReport = async () => {
    if (!reportMessage.trim() || reportMessage.trim().length < 10) {
      setReportErr("Message must be at least 10 characters.");
      return;
    }

    setReportLoading(true);
    setReportErr("");

    try {
      await reportAPI.create({ product_id: reportProduct.id, message: reportMessage.trim() });
      setReportModal(false);
      setReportMessage("");
      setReportProduct(null);
      showToast("Report submitted successfully.");
    } catch (err) {
      setReportErr(err.response?.data?.message || "Failed to submit report.");
    } finally {
      setReportLoading(false);
    }
  };

  const counts = {
    pending: products.filter((product) => product.status === "pending").length,
    under_review: products.filter((product) => product.status === "under_review").length,
    active: products.filter((product) => product.status === "active").length,
    rejected: products.filter((product) => product.status === "rejected").length,
  };

  const filteredProducts = products.filter((product) => {
    if (!search) return true;
    const keyword = search.toLowerCase();
    return product.name.toLowerCase().includes(keyword) || product.brand.toLowerCase().includes(keyword);
  });

  const selectedLabel = VALIDITY_OPTIONS.find((option) => option.value === form.validity_years)?.label || form.validity_years;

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

      <div className="max-w-6xl mx-auto px-4 py-6">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-xl font-bold text-gray-900">My Products</h1>
            <p className="text-sm text-gray-500 mt-0.5">Welcome, {user?.name}</p>
          </div>
          <button
            onClick={() => {
              setShowForm(true);
              setFormErr("");
              setForm(EMPTY_FORM);
            }}
            className="bg-green-900 hover:bg-green-800 text-white text-sm font-semibold px-4 py-2 rounded-xl shadow-sm transition-colors"
          >
            + Submit Product
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
          <StatCard label="Pending" value={counts.pending} color="border-l-amber-400" />
          <StatCard label="Under Review" value={counts.under_review} color="border-l-blue-400" />
          <StatCard label="Active" value={counts.active} color="border-l-green-500" />
          <StatCard label="Rejected" value={counts.rejected} color="border-l-red-400" />
        </div>

        <div className="flex gap-1 mb-5 border-b border-gray-200">
          {["products", "reports"].map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-2.5 text-sm font-medium capitalize border-b-2 transition-colors -mb-px ${
                activeTab === tab ? "border-green-700 text-green-800" : "border-transparent text-gray-500 hover:text-gray-700"
              }`}
            >
              {tab === "products" ? "My Products" : "My Reports"}
            </button>
          ))}
        </div>

        {activeTab === "products" && (
          <>
            <div className="mb-4">
              <input
                type="text"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search products..."
                className="w-full max-w-xs border border-gray-200 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-700 bg-white"
              />
            </div>

            {loading ? (
              <div className="flex justify-center py-16">
                <div className="w-8 h-8 border-[3px] border-green-700 border-t-transparent rounded-full animate-spin" />
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="bg-white rounded-2xl border border-gray-100 p-10 text-center">
                <div className="w-12 h-12 rounded-2xl bg-gray-100 flex items-center justify-center mx-auto mb-3">
                  <svg className="w-6 h-6 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M20 7l-8-4-8 4m16 0v10l-8 4m-8-4V7m8 10v-10" />
                  </svg>
                </div>
                <p className="text-gray-500 text-sm font-medium">No products yet</p>
                <p className="text-gray-400 text-xs mt-1">Click "Submit Product" to get started.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {filteredProducts.map((product) => (
                  <div
                    key={product.id}
                    className="bg-white rounded-2xl border border-gray-100 p-4 hover:border-green-200 hover:shadow-sm transition-all cursor-pointer"
                    onClick={() => navigate(`/products/${product.id}`)}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-gray-900 text-sm">{product.name}</span>
                          {product.product_code && (
                            <code className="text-xs bg-green-50 text-green-800 px-2 py-0.5 rounded-lg font-mono">
                              {product.product_code}
                            </code>
                          )}
                        </div>
                        <p className="text-xs text-gray-400 mt-0.5">{product.brand} · {getCategoryLabel(product.category)}</p>
                        {product.rejection_note && (
                          <p className="text-xs text-red-600 mt-1 bg-red-50 px-2 py-1 rounded-lg">
                            Rejected: {product.rejection_note}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 flex-shrink-0">
                        <StatusBadge status={product.status} />
                        {(product.status === "rejected" || product.status === "expired") && (
                          <button
                            onClick={(event) => {
                              event.stopPropagation();
                              product.status === "rejected" ? handleResubmit(product) : handleRenew(product);
                            }}
                            className={`text-xs px-3 py-1.5 rounded-xl font-semibold transition-colors ${
                              product.status === "rejected"
                                ? "bg-blue-700 hover:bg-blue-600 text-white"
                                : "bg-amber-600 hover:bg-amber-500 text-white"
                            }`}
                          >
                            {product.status === "rejected" ? "Resubmit" : "Renew"}
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-gray-400 mt-2">
                      Submitted {formatDate(product.submitted_at, { day: "2-digit", month: "short", year: "numeric" })}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {activeTab === "reports" && (
          <>
            {reportsLoading ? (
              <div className="flex justify-center py-16">
                <div className="w-8 h-8 border-[3px] border-green-700 border-t-transparent rounded-full animate-spin" />
              </div>
            ) : myReports.length === 0 ? (
              <div className="bg-white rounded-2xl border border-gray-100 p-10 text-center">
                <p className="text-gray-500 text-sm">No reports submitted yet.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {myReports.map((report) => (
                  <div key={report.id} className="bg-white rounded-2xl border border-gray-100 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-gray-900 text-sm">{report.product_name}</p>
                        <p className="text-xs text-gray-500 mt-1 line-clamp-2">{report.message}</p>
                        {report.admin_note && (
                          <p className="text-xs text-blue-700 mt-2 bg-blue-50 px-2.5 py-1.5 rounded-lg">
                            Admin note: {report.admin_note}
                          </p>
                        )}
                      </div>
                      <div className="flex-shrink-0">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border ${
                            report.status === "approved"
                              ? "bg-green-50 text-green-700 border-green-200"
                              : report.status === "rejected"
                                ? "bg-red-50 text-red-700 border-red-200"
                                : report.status === "resubmission_requested"
                                  ? "bg-purple-50 text-purple-700 border-purple-200"
                                  : "bg-amber-50 text-amber-700 border-amber-200"
                          }`}
                        >
                          {report.status.replace(/_/g, " ")}
                        </span>
                      </div>
                    </div>
                    <p className="text-xs text-gray-400 mt-2">
                      {formatDate(report.created_at, { day: "2-digit", month: "short", year: "numeric" })}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg my-4">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
              <h2 className="font-semibold text-gray-900">Submit New Product</h2>
              <button onClick={() => setShowForm(false)} className="text-gray-400 hover:text-gray-600 p-1 rounded-lg hover:bg-gray-100">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1.5">Product Name *</label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-700 bg-gray-50 focus:bg-white"
                    placeholder="e.g. Premium Cooking Oil"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1.5">Brand *</label>
                  <input
                    type="text"
                    value={form.brand}
                    onChange={(event) => setForm((current) => ({ ...current, brand: event.target.value }))}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-700 bg-gray-50 focus:bg-white"
                    placeholder="Brand name"
                    required
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1.5">Category *</label>
                  <select
                    value={form.category}
                    onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-700 bg-gray-50 focus:bg-white"
                    required
                  >
                    <option value="">Select category</option>
                    {CATEGORY_OPTIONS.map((category) => (
                      <option key={category.value} value={category.value}>
                        {category.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1.5">Country Code</label>
                  <input
                    type="text"
                    value={form.country_code}
                    onChange={(event) => setForm((current) => ({ ...current, country_code: event.target.value.toUpperCase() }))}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-700 bg-gray-50 focus:bg-white"
                    maxLength={2}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1.5">Manufacturer *</label>
                <input
                  type="text"
                  value={form.manufacturer}
                  onChange={(event) => setForm((current) => ({ ...current, manufacturer: event.target.value }))}
                  className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-700 bg-gray-50 focus:bg-white"
                  placeholder="Manufacturer or producer name"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1.5">Description</label>
                <textarea
                  value={form.description}
                  onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
                  className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-700 bg-gray-50 focus:bg-white resize-none"
                  rows={2}
                  placeholder="Product description"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1.5">Ingredients</label>
                <textarea
                  value={form.ingredients}
                  onChange={(event) => setForm((current) => ({ ...current, ingredients: event.target.value }))}
                  className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-700 bg-gray-50 focus:bg-white resize-none"
                  rows={2}
                  placeholder="List of ingredients"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1.5">Requested Certificate Validity</label>
                <div className="grid grid-cols-5 gap-2">
                  {VALIDITY_OPTIONS.map(({ label, value }) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setForm((current) => ({ ...current, validity_years: value }))}
                      className={`py-2 rounded-xl border-2 text-sm font-semibold transition-all ${
                        form.validity_years === value
                          ? "border-green-700 bg-green-50 text-green-800"
                          : "border-gray-200 text-gray-500 hover:border-gray-300"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-gray-400 mt-1.5">
                  Requesting {selectedLabel === "10s" ? "10-second (demo)" : selectedLabel} validity. Final duration is determined by the reviewing admin.
                </p>
              </div>

              {formErr && <div className="bg-red-50 border border-red-200 text-red-700 text-xs px-3 py-2.5 rounded-xl">{formErr}</div>}

              <div className="flex gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="flex-1 border border-gray-200 text-gray-600 py-2.5 rounded-xl text-sm font-medium hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 bg-green-900 hover:bg-green-800 text-white py-2.5 rounded-xl text-sm font-semibold disabled:opacity-60"
                >
                  {submitting ? "Submitting..." : "Submit Product"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {reportModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
              <div>
                <h2 className="font-semibold text-gray-900">Submit Report</h2>
                <p className="text-xs text-gray-400 mt-0.5">{reportProduct?.name}</p>
              </div>
              <button onClick={() => setReportModal(false)} className="text-gray-400 hover:text-gray-600 p-1 rounded-lg hover:bg-gray-100">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Report message</label>
                <textarea
                  value={reportMessage}
                  onChange={(event) => setReportMessage(event.target.value)}
                  className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-700 resize-none bg-gray-50 focus:bg-white"
                  rows={4}
                  placeholder="Describe the issue with this product (minimum 10 characters)"
                />
              </div>
              {reportErr && <div className="bg-red-50 border border-red-200 text-red-700 text-xs px-3 py-2.5 rounded-xl">{reportErr}</div>}
              <div className="flex gap-3">
                <button
                  onClick={() => setReportModal(false)}
                  className="flex-1 border border-gray-200 text-gray-600 py-2.5 rounded-xl text-sm font-medium hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  onClick={submitReport}
                  disabled={reportLoading}
                  className="flex-1 bg-red-600 hover:bg-red-500 text-white py-2.5 rounded-xl text-sm font-semibold disabled:opacity-60"
                >
                  {reportLoading ? "Submitting..." : "Submit Report"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
