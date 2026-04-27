import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import Navbar from "../components/Navbar";
import { productAPI, reportAPI } from "../utils/api";
import { formatDate, getCategoryLabel } from "../utils/ui";

const BACKEND = import.meta.env.VITE_BACKEND_URL || "http://localhost:5000";

const CAT_PALETTE = {
  Makanan: { pill: "bg-amber-100 text-amber-800 border-amber-200", bar: "#f59e0b" },
  Minuman: { pill: "bg-sky-100 text-sky-800 border-sky-200", bar: "#0ea5e9" },
  "Makanan & Minuman": { pill: "bg-amber-100 text-amber-800 border-amber-200", bar: "#f59e0b" },
  Kosmetik: { pill: "bg-rose-100 text-rose-800 border-rose-200", bar: "#f43f5e" },
  "Kosmetik & Perawatan": { pill: "bg-rose-100 text-rose-800 border-rose-200", bar: "#f43f5e" },
  Obat: { pill: "bg-violet-100 text-violet-800 border-violet-200", bar: "#8b5cf6" },
  Suplemen: { pill: "bg-teal-100 text-teal-800 border-teal-200", bar: "#14b8a6" },
  "Farmasi & Suplemen": { pill: "bg-teal-100 text-teal-800 border-teal-200", bar: "#14b8a6" },
  "Produk Bayi": { pill: "bg-pink-100 text-pink-800 border-pink-200", bar: "#ec4899" },
  "Produk Rumah Tangga": { pill: "bg-cyan-100 text-cyan-800 border-cyan-200", bar: "#06b6d4" },
  Lainnya: { pill: "bg-gray-100 text-gray-600 border-gray-200", bar: "#6b7280" },
  default: { pill: "bg-gray-100 text-gray-600 border-gray-200", bar: "#6b7280" },
};

const getCat = (category) => CAT_PALETTE[category] || CAT_PALETTE.default;

function ExpiryChip({ date }) {
  if (!date) return null;

  const daysRemaining = Math.ceil((new Date(date) - new Date()) / 86400000);

  if (daysRemaining <= 30) {
    return (
      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-red-50 text-red-600 border border-red-200">
        {daysRemaining > 0 ? `Expires in ${daysRemaining}d` : "Expired"}
      </span>
    );
  }

  if (daysRemaining <= 90) {
    return (
      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
        {Math.ceil(daysRemaining / 30)} mo left
      </span>
    );
  }

  return (
    <span className="text-[11px] text-gray-400">
      {formatDate(date, { day: "2-digit", month: "short", year: "numeric" })}
    </span>
  );
}

function ProductCard({ product, currentUserId, isAdmin, isGuest, onReport, onDelete }) {
  const navigate = useNavigate();
  const isOwn = product.user_id === currentUserId;
  const hasCertificate = Boolean(product.pdf_path);
  const categoryStyle = getCat(product.category);
  const canOpenVerification = Boolean(product.product_code);
  const detailLabel = isGuest ? "Verify" : "Details";

  const handlePrimaryAction = () => {
    if (isGuest) {
      if (canOpenVerification) navigate(`/verify/${product.product_code}`);
      return;
    }

    navigate(`/products/${product.id}`);
  };

  return (
    <div className="group bg-white rounded-2xl border border-gray-100 shadow-sm hover:shadow-lg hover:-translate-y-1 transition-all duration-200 flex flex-col overflow-hidden">
      <div className="h-1 w-full flex-shrink-0" style={{ background: categoryStyle.bar }} />

      <div className="p-4 flex flex-col flex-1 gap-3">
        <div className="flex items-start justify-between gap-2">
          <span className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border ${categoryStyle.pill}`}>
            {getCategoryLabel(product.category)}
          </span>
          <span className="flex items-center gap-1 shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
            <span className="text-[11px] font-semibold text-green-700">Active</span>
          </span>
        </div>

        <div>
          <h3 className="font-bold text-gray-900 text-sm leading-snug line-clamp-2 group-hover:text-green-900 transition-colors">
            {product.name}
          </h3>
          <p className="text-xs text-gray-500 mt-0.5 truncate">
            {product.brand}
            {product.manufacturer && product.manufacturer !== product.brand ? ` · ${product.manufacturer}` : ""}
          </p>
        </div>

        {product.product_code && (
          <code className="self-start text-[11px] font-mono bg-green-50 text-green-800 border border-green-100 px-2.5 py-1 rounded-lg tracking-wider">
            {product.product_code}
          </code>
        )}

        <div className="flex items-center justify-between mt-auto pt-3 border-t border-gray-50">
          <div className="flex items-center gap-1.5 min-w-0">
            <div className="w-5 h-5 rounded-full bg-gray-100 flex items-center justify-center shrink-0">
              <span className="text-[9px] font-bold text-gray-500">{product.user_name?.[0]?.toUpperCase()}</span>
            </div>
            <span className="text-[11px] text-gray-400 truncate">{product.user_name}</span>
          </div>
          <ExpiryChip date={product.expired_at} />
        </div>

        <div className="flex gap-2">
          <button
            onClick={handlePrimaryAction}
            disabled={isGuest && !canOpenVerification}
            className="flex-1 text-xs font-semibold text-gray-700 border border-gray-200 hover:border-gray-300 hover:bg-gray-50 py-2 rounded-xl transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {detailLabel}
          </button>

          {hasCertificate ? (
            <a
              href={`${BACKEND}${product.pdf_path}`}
              target="_blank"
              rel="noreferrer"
              className="flex-1 text-xs font-semibold text-green-800 border border-green-200 hover:bg-green-50 py-2 rounded-xl transition-colors text-center"
            >
              Certificate
            </a>
          ) : (
            <span className="flex-1 text-xs font-semibold text-gray-300 border border-gray-100 py-2 rounded-xl text-center cursor-not-allowed">
              Certificate
            </span>
          )}

          {isAdmin ? (
            <button
              onClick={() => onDelete(product)}
              className="text-[11px] font-semibold text-red-500 border border-red-100 hover:border-red-400 hover:bg-red-50 hover:text-red-700 px-2.5 py-2 rounded-xl transition-colors"
            >
              Delete
            </button>
          ) : !isGuest && !isOwn ? (
            <button
              onClick={() => onReport(product)}
              className="text-[11px] font-semibold text-red-400 border border-red-100 hover:border-red-300 hover:bg-red-50 hover:text-red-600 px-2.5 py-2 rounded-xl transition-colors"
            >
              Report
            </button>
          ) : null}
        </div>

        {product.product_code && (
          <Link
            to={`/verify/${product.product_code}`}
            className="text-[11px] text-center text-gray-400 hover:text-green-700 transition-colors"
          >
            Open blockchain verification
          </Link>
        )}
      </div>
    </div>
  );
}

function ReportModal({ product, onClose, onSuccess }) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async () => {
    if (message.trim().length < 10) {
      setError("Please enter at least 10 characters.");
      return;
    }

    setBusy(true);
    setError("");

    try {
      await reportAPI.create({ product_id: product.id, message: message.trim() });
      setDone(true);
      setTimeout(onSuccess, 1600);
    } catch (err) {
      setError(err.response?.data?.message || err.response?.data?.error || "Failed to submit report.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden">
        {done ? (
          <div className="p-10 text-center">
            <div className="w-16 h-16 rounded-full bg-green-50 border-2 border-green-200 flex items-center justify-center mx-auto mb-4">
              <svg className="w-8 h-8 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <p className="font-bold text-gray-900">Report submitted</p>
            <p className="text-sm text-gray-400 mt-1">Our team will review it shortly.</p>
          </div>
        ) : (
          <>
            <div className="bg-red-700 px-6 py-4">
              <p className="text-white font-bold">Report Product</p>
              <p className="text-red-200 text-sm truncate mt-0.5">{product.name}</p>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-sm text-gray-500">
                Explain why this product certificate should be reviewed again.
              </p>

              <div>
                <textarea
                  autoFocus
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  rows={4}
                  placeholder="Example: The ingredient list appears incomplete or inconsistent with the certificate."
                  className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm resize-none bg-gray-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-400"
                />
                <p className={`text-xs mt-1 text-right transition-colors ${message.length < 10 ? "text-gray-300" : "text-green-600 font-medium"}`}>
                  {message.length} characters {message.length >= 10 && "OK"}
                </p>
              </div>

              {error && (
                <p className="text-sm text-red-600 bg-red-50 border border-red-100 px-3 py-2 rounded-xl">
                  {error}
                </p>
              )}
            </div>

            <div className="px-6 pb-6 flex gap-2.5">
              <button onClick={onClose} className="flex-1 border border-gray-200 text-gray-600 py-2.5 rounded-xl text-sm font-medium hover:bg-gray-50">
                Cancel
              </button>
              <button
                onClick={submit}
                disabled={busy || message.trim().length < 10}
                className="flex-1 bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white py-2.5 rounded-xl text-sm font-semibold transition-colors"
              >
                {busy ? "Submitting..." : "Submit Report"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function DeleteModal({ product, onClose, onSuccess }) {
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const handleDelete = async () => {
    if (!note.trim()) {
      setError("A reason is required.");
      return;
    }

    setBusy(true);
    setError("");

    try {
      await productAPI.remove(product.id, { note: note.trim() });
      onSuccess();
    } catch (err) {
      setError(err.response?.data?.message || err.response?.data?.error || "Delete failed.");
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden">
        <div className="bg-red-600 px-6 py-4 flex items-start justify-between">
          <div>
            <p className="text-white font-bold">Delete Product</p>
            <p className="text-red-200 text-sm truncate mt-0.5">{product.name}</p>
          </div>
          <button onClick={onClose} className="text-red-200 hover:text-white p-1 rounded-lg hover:bg-red-500 transition-colors">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-xs text-red-700">
            This action is permanent and cannot be undone. All certifications for this product will be deactivated.
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">Reason for deletion</label>
            <textarea
              autoFocus
              value={note}
              onChange={(event) => {
                setNote(event.target.value);
                setError("");
              }}
              rows={3}
              placeholder="Provide a reason for deleting this product..."
              className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm resize-none bg-gray-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-red-500 transition-colors"
            />
          </div>

          {error && <p className="text-xs text-red-500 bg-red-50 border border-red-100 px-3 py-2 rounded-xl">{error}</p>}

          <div className="flex gap-3">
            <button onClick={onClose} className="flex-1 border border-gray-200 text-gray-600 py-2.5 rounded-xl text-sm font-medium hover:bg-gray-50 transition-colors">
              Cancel
            </button>
            <button
              onClick={handleDelete}
              disabled={busy || !note.trim()}
              className="flex-1 bg-red-600 hover:bg-red-500 disabled:opacity-40 text-white py-2.5 rounded-xl text-sm font-semibold transition-colors"
            >
              {busy ? "Deleting..." : "Delete Product"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ProductList() {
  const { user } = useAuth();
  const userRole = user?.role;
  const defaultExcludeMine = userRole === "user";

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [catFilter, setCatFilter] = useState("all");
  const [excludeMine, setExcludeMine] = useState(false);
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, pages: 1 });
  const [reportTarget, setReportTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [toast, setToast] = useState(null);

  const catsFetched = useRef(false);
  const excludeInitialized = useRef(false);

  useEffect(() => {
    if (userRole === "user" && !excludeInitialized.current) {
      setExcludeMine(true);
      excludeInitialized.current = true;
      return;
    }

    if (!userRole) {
      setExcludeMine(false);
      excludeInitialized.current = false;
    }
  }, [userRole]);

  const showToast = (message, type = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const load = useCallback(async (nextPage = 1) => {
    setLoading(true);

    try {
      const params = { page: nextPage, limit: 12 };
      if (submitted) params.search = submitted;
      if (catFilter !== "all") params.category = catFilter;
      if (userRole === "user" && excludeMine) params.exclude_own = true;

      const { data } = await productAPI.browse(params);
      setProducts(data.data);
      setPagination(data.pagination);
      setPage(nextPage);

      if (!catsFetched.current) {
        catsFetched.current = true;
        const all = await productAPI.browse({ limit: 200 });
        const uniqueCategories = [...new Set(all.data.data.map((product) => product.category).filter(Boolean))].sort();
        setCategories(uniqueCategories);
      }
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  }, [submitted, catFilter, excludeMine, userRole]);

  useEffect(() => {
    load(1);
  }, [load]);

  const handleSearch = (event) => {
    event.preventDefault();
    setSubmitted(search.trim());
  };

  const clearFilters = () => {
    setSearch("");
    setSubmitted("");
    setCatFilter("all");
    setExcludeMine(defaultExcludeMine);
  };

  const hasFilters = submitted || catFilter !== "all" || excludeMine !== defaultExcludeMine;
  const isGuest = !user;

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

      <div className="bg-white border-b border-gray-100">
        <div className="max-w-6xl mx-auto px-4 py-7">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div>
              <div className="flex items-center gap-2.5 mb-1">
                <div className="w-8 h-8 rounded-xl bg-green-900 flex items-center justify-center shrink-0">
                  <svg className="w-4 h-4 text-yellow-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z" />
                  </svg>
                </div>
                <h1 className="text-xl font-bold text-gray-900">Browse Certified Products</h1>
              </div>
              <p className="text-sm text-gray-400 ml-10">
                {loading ? "Loading products..." : `${pagination.total} active products available`}
              </p>
            </div>

            <form onSubmit={handleSearch} className="flex gap-2 w-full md:w-auto">
              <div className="relative flex-1 md:w-72">
                <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                <input
                  type="text"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search by product, brand, manufacturer, or code..."
                  className="w-full pl-9 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm bg-gray-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-green-700 transition-colors"
                />
              </div>
              <button type="submit" className="px-4 py-2.5 bg-green-900 hover:bg-green-800 text-white text-sm font-semibold rounded-xl transition-colors">
                Search
              </button>
            </form>
          </div>

          <div className="flex flex-wrap gap-3 mt-5 items-center">
            {userRole === "user" && (
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-gray-200 bg-gray-50 text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={excludeMine}
                  onChange={(event) => setExcludeMine(event.target.checked)}
                  className="rounded border-gray-300 text-green-700 focus:ring-green-700"
                />
                Hide my products
              </label>
            )}

            {isGuest && (
              <p className="text-xs text-gray-400">
                Browse is open to everyone. Sign in to report products or hide your own listings.
              </p>
            )}
          </div>

          {categories.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-5">
              <button
                onClick={() => setCatFilter("all")}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                  catFilter === "all"
                    ? "bg-green-900 text-white border-green-900"
                    : "bg-white text-gray-500 border-gray-200 hover:border-gray-300"
                }`}
              >
                All categories
              </button>

              {categories.map((category) => (
                <button
                  key={category}
                  onClick={() => setCatFilter(catFilter === category ? "all" : category)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                    catFilter === category
                      ? getCat(category).pill
                      : "bg-white text-gray-500 border-gray-200 hover:border-gray-300"
                  }`}
                >
                  {getCategoryLabel(category)}
                </button>
              ))}

              {hasFilters && (
                <button
                  onClick={clearFilters}
                  className="px-3.5 py-1.5 rounded-full text-xs font-semibold border border-dashed border-gray-300 text-gray-400 hover:text-red-500 hover:border-red-300 transition-colors"
                >
                  Reset filters
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 py-6">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-32 gap-3">
            <div className="w-9 h-9 border-[3px] border-green-700 border-t-transparent rounded-full animate-spin" />
            <p className="text-sm text-gray-400">Loading products...</p>
          </div>
        ) : products.length === 0 ? (
          <div className="text-center py-28">
            <div className="w-16 h-16 rounded-2xl bg-gray-100 flex items-center justify-center mx-auto mb-4">
              <svg className="w-8 h-8 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
              </svg>
            </div>
            <p className="text-gray-500 font-semibold">No products matched your filters</p>
            <p className="text-gray-400 text-sm mt-1">Try a different keyword or category.</p>
            {hasFilters && (
              <button onClick={clearFilters} className="mt-4 text-sm text-green-700 hover:text-green-900 font-semibold underline underline-offset-2">
                Reset filters
              </button>
            )}
          </div>
        ) : (
          <>
            {(hasFilters || excludeMine) && (
              <p className="text-sm text-gray-500 mb-4">
                <span className="font-semibold text-gray-800">{pagination.total}</span> results
                {submitted && (
                  <span className="ml-2 bg-green-50 text-green-800 border border-green-100 px-2 py-0.5 rounded-full text-xs">
                    "{submitted}"
                  </span>
                )}
                {catFilter !== "all" && (
                  <span className={`ml-1 px-2 py-0.5 rounded-full text-xs border ${getCat(catFilter).pill}`}>
                    {getCategoryLabel(catFilter)}
                  </span>
                )}
                {userRole === "user" && excludeMine && (
                  <span className="ml-1 px-2 py-0.5 rounded-full text-xs border bg-blue-50 text-blue-700 border-blue-200">
                    My products hidden
                  </span>
                )}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {products.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  currentUserId={user?.id}
                  isAdmin={userRole === "admin"}
                  isGuest={isGuest}
                  onReport={setReportTarget}
                  onDelete={setDeleteTarget}
                />
              ))}
            </div>

            {pagination.pages > 1 && (
              <div className="mt-8 flex items-center justify-between flex-wrap gap-3">
                <p className="text-xs text-gray-400">
                  Page {page} of {pagination.pages} · {pagination.total} products
                </p>
                <div className="flex gap-1.5">
                  <button
                    onClick={() => load(page - 1)}
                    disabled={page <= 1}
                    className="px-3 h-8 rounded-lg text-xs font-medium text-gray-600 border border-gray-200 hover:bg-gray-50 disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    Previous
                  </button>
                  {Array.from({ length: Math.min(pagination.pages, 7) }, (_, index) => index + 1).map((pageNumber) => (
                    <button
                      key={pageNumber}
                      onClick={() => load(pageNumber)}
                      className={`w-8 h-8 rounded-lg text-xs font-medium transition-colors ${
                        pageNumber === page
                          ? "bg-green-900 text-white"
                          : "text-gray-600 border border-gray-200 hover:bg-gray-50"
                      }`}
                    >
                      {pageNumber}
                    </button>
                  ))}
                  <button
                    onClick={() => load(page + 1)}
                    disabled={page >= pagination.pages}
                    className="px-3 h-8 rounded-lg text-xs font-medium text-gray-600 border border-gray-200 hover:bg-gray-50 disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {reportTarget && (
        <ReportModal
          product={reportTarget}
          onClose={() => setReportTarget(null)}
          onSuccess={() => {
            setReportTarget(null);
            showToast("Report submitted successfully. Our team will review it soon.");
          }}
        />
      )}

      {deleteTarget && (
        <DeleteModal
          product={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onSuccess={() => {
            setDeleteTarget(null);
            showToast("Product deleted successfully.");
            load(page);
          }}
        />
      )}
    </div>
  );
}
