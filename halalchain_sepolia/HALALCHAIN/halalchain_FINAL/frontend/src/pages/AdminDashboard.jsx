import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import Navbar from "../components/Navbar";
import StatusBadge from "../components/StatusBadge";
import { productAPI } from "../utils/api";
import { storeHashOnChain } from "../utils/blockchain";
import { formatDate } from "../utils/ui";

const BACKEND   = import.meta.env.VITE_BACKEND_URL || "http://localhost:5000";
const ETHERSCAN = "https://sepolia.etherscan.io";

const STATUS_TABS = [
  { key: "all",          label: "All"          },
  { key: "pending",      label: "Pending"       },
  { key: "under_review", label: "Under Review"  },
  { key: "active",       label: "Active"        },
  { key: "rejected",     label: "Rejected"      },
  { key: "expired",      label: "Expired"       },
];

const STAT_CARDS = [
  { key: "pending",      label: "Pending",      cls: "border-l-amber-400"  },
  { key: "under_review", label: "Under Review", cls: "border-l-blue-400"   },
  { key: "active",       label: "Active",       cls: "border-l-green-500"  },
  { key: "rejected",     label: "Rejected",     cls: "border-l-red-400"    },
  { key: "expired",      label: "Expired",      cls: "border-l-gray-400"   },
];

const VALIDITY_OPTIONS = [
  { label: "10s", value: 10,                   demo: true  },
  { label: "2yr", value: 2 * 365 * 24 * 3600, demo: false },
  { label: "3yr", value: 3 * 365 * 24 * 3600, demo: false },
  { label: "4yr", value: 4 * 365 * 24 * 3600, demo: false },
  { label: "5yr", value: 5 * 365 * 24 * 3600, demo: false },
];

function availableActions(status) {
  if (status === "pending" || status === "resubmitted") return ["start_review"];
  if (status === "under_review")                        return ["approve", "reject"];
  return [];
}

export default function AdminDashboard() {
  const navigate = useNavigate();

  const [tab,        setTab]        = useState("pending");
  const [products,   setProducts]   = useState([]);
  const [counts,     setCounts]     = useState({});
  const [pagination, setPagination] = useState({ total: 0, pages: 1, page: 1 });
  const [loading,    setLoading]    = useState(true);
  const [search,     setSearch]     = useState("");
  const [selected,   setSelected]   = useState(null);
  const [modal,      setModal]      = useState(false);
  const [action,     setAction]     = useState("");
  const [notes,      setNotes]      = useState("");
  const [validitySeconds, setValiditySeconds] = useState(10);

  const [approveStep,   setApproveStep]   = useState("idle");
  const [approveStatus, setApproveStatus] = useState("");
  const [approveError,  setApproveError]  = useState("");
  const [approveTxHash, setApproveTxHash] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [actionErr,  setActionErr]  = useState("");
  const [toast,      setToast]      = useState(null);

  const [deleteModal,  setDeleteModal]  = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteNote,   setDeleteNote]   = useState("");
  const [deleteErr,    setDeleteErr]    = useState("");
  const [deleting,     setDeleting]     = useState(false);

  const showToast = useCallback((msg, type = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  }, []);

  const load = useCallback(async (page = 1) => {
    setLoading(true);
    try {
      const params = { page, limit: 15 };
      if (tab !== "all") params.status = tab;
      if (search)        params.search = search;
      const { data } = await productAPI.list(params);
      setProducts(data.data);
      setPagination(data.pagination);
    } finally { setLoading(false); }
  }, [tab, search]);

  const loadCounts = useCallback(async () => {
    const statuses = ["pending", "under_review", "active", "rejected", "expired"];
    const results  = await Promise.allSettled(
      statuses.map(s => productAPI.list({ status: s, limit: 1 }).then(r => r.data.pagination.total))
    );
    const obj = {};
    statuses.forEach((s, i) => {
      obj[s] = results[i].status === "fulfilled" ? results[i].value : 0;
    });
    setCounts(obj);
  }, []);

  useEffect(() => { load(); loadCounts(); }, [tab, search]);

  const openModal = (product) => {
    setSelected(product);
    setAction("");
    setNotes("");
    setActionErr("");
    setApproveStep("idle");
    setApproveStatus("");
    setApproveError("");
    setApproveTxHash("");
    setValiditySeconds(10);
    setModal(true);
  };

  const closeModal = () => {
    const busy = ["preparing", "metamask", "confirming", "finalizing"];
    if (busy.includes(approveStep)) return;
    setModal(false);
  };

  const openDeleteModal = (product) => {
    setDeleteTarget(product);
    setDeleteNote("");
    setDeleteErr("");
    setDeleteModal(true);
  };

  const submitDelete = async () => {
    if (!deleteNote.trim()) return setDeleteErr("Deletion note is required.");
    setDeleting(true);
    try {
      await productAPI.remove(deleteTarget.id, { note: deleteNote });
      setDeleteModal(false);
      load(); loadCounts();
      showToast("Product deleted.");
    } catch (err) {
      setDeleteErr(err.response?.data?.message || "Delete failed.");
    } finally { setDeleting(false); }
  };

  const submitNonApproveAction = async () => {
    if (!notes.trim()) return setActionErr("A note is required.");
    setSubmitting(true);
    setActionErr("");
    try {
      await productAPI.updateStatus(selected.id, { action, notes });
      setModal(false);
      load(); loadCounts();
      showToast(action === "reject" ? "Product rejected." : "Review started.");
    } catch (err) {
      setActionErr(err.response?.data?.message || "Action failed.");
    } finally { setSubmitting(false); }
  };

  const submitApprove = async () => {
    if (!notes.trim()) return setActionErr("A note is required.");
    setActionErr("");
    setApproveError("");
    setApproveStep("preparing");
    setApproveStatus("Fetching product data...");

    let approveData;
    try {
      const { data } = await productAPI.getApproveData(selected.id);
      approveData = data.data;
    } catch (err) {
      setApproveError(err.response?.data?.message || "Failed to fetch product data.");
      setApproveStep("error");
      return;
    }

    const issuedAt  = new Date();
    const expiredAt = new Date(issuedAt.getTime() + validitySeconds * 1000);

    setApproveStep("metamask");
    let bcResult;
    try {
      bcResult = await storeHashOnChain(
        approveData.productCode,
        approveData.manufacturer,
        issuedAt.toISOString(),
        expiredAt.toISOString(),
        (msg) => {
          setApproveStatus(msg);
          if (msg.includes("Waiting for confirmation")) setApproveStep("confirming");
        }
      );
    } catch (err) {
      setApproveError(err.message);
      setApproveStep("error");
      return;
    }

    setApproveStep("finalizing");
    setApproveStatus("Transaction confirmed. Issuing certificate...");
    setApproveTxHash(bcResult.txHash);

    try {
      await productAPI.approveOnChain(selected.id, {
        notes,
        validity_seconds: validitySeconds,
        tx_hash:          bcResult.txHash,
        block_number:     bcResult.blockNumber,
        issued_at:        issuedAt.toISOString(),
        expired_at:       expiredAt.toISOString(),
        content_hash:     bcResult.contentHash,
      });
    } catch (err) {
      setApproveError(
        (err.response?.data?.message || err.message) +
        "\n\nNote: The blockchain transaction was already confirmed. " +
        "TX: " + bcResult.txHash
      );
      setApproveStep("error");
      return;
    }

    setApproveStep("done");
    load(); loadCounts();
    showToast("Product approved. Certificate issued on Sepolia.");
  };

  const handleSubmit = () => {
    if (!action) return setActionErr("Please select an action.");
    if (action === "approve") return submitApprove();
    return submitNonApproveAction();
  };

  const isApproveInProgress =
    ["preparing", "metamask", "confirming", "finalizing"].includes(approveStep);

  const selectedValidityLabel =
    VALIDITY_OPTIONS.find(o => o.value === validitySeconds)?.label || validitySeconds + "s";

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />

      {toast && (
        <div className={`fixed top-4 right-4 z-50 px-4 py-3 rounded-xl shadow-lg text-sm font-medium max-w-sm ${
          toast.type === "success" ? "bg-green-800 text-white" : "bg-red-600 text-white"
        }`}>{toast.msg}</div>
      )}

      <div className="max-w-7xl mx-auto px-4 py-6">
        <div className="mb-6">
          <h1 className="text-xl font-bold text-gray-900">Admin Dashboard</h1>
          <p className="text-gray-500 text-sm mt-0.5">Manage halal certification submissions</p>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-6">
          {STAT_CARDS.map(({ key, label, cls }) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`bg-white rounded-2xl border border-gray-100 border-l-4 ${cls} p-4 text-left transition-all hover:shadow-sm ${
                tab === key ? "ring-2 ring-green-700 ring-offset-1" : ""
              }`}
            >
              <p className="text-xs font-medium text-gray-500">{label}</p>
              <p className="text-2xl font-bold text-gray-900 mt-1">{counts[key] ?? "-"}</p>
            </button>
          ))}
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden shadow-sm">
          <div className="border-b border-gray-100 px-4 py-3 flex items-center justify-between flex-wrap gap-3">
            <div className="flex gap-1 flex-wrap">
              {STATUS_TABS.map(t => (
                <button
                  key={t.key}
                  onClick={() => setTab(t.key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                    tab === t.key ? "bg-green-900 text-white" : "text-gray-600 hover:bg-gray-100"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search by name, brand, code..."
              className="border border-gray-200 rounded-xl px-3.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-700 w-64 bg-gray-50 focus:bg-white"
            />
          </div>

          {loading ? (
            <div className="py-20 flex justify-center">
              <div className="w-7 h-7 border-[3px] border-green-700 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : products.length === 0 ? (
            <div className="py-20 text-center">
              <p className="text-gray-400 text-sm">No products found.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-100">
                    <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Product</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Code</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Submitter</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Status</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Submitted</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Expires</th>
                    <th className="px-4 py-3 w-36" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {products.map(p => (
                    <tr key={p.id} className="hover:bg-gray-50/80 transition-colors">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-gray-900">{p.name}</p>
                        <p className="text-xs text-gray-400 mt-0.5">{p.brand} · {p.category}</p>
                      </td>
                      <td className="px-4 py-3">
                        {p.product_code
                          ? <code className="text-xs bg-green-50 text-green-800 border border-green-100 px-2 py-0.5 rounded-lg font-mono">{p.product_code}</code>
                          : <span className="text-gray-300 text-xs">-</span>}
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-500">{p.user_name}</td>
                      <td className="px-4 py-3"><StatusBadge status={p.status} /></td>
                      <td className="px-4 py-3 text-xs text-gray-500">
                        {formatDate(p.submitted_at)}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {p.expired_at
                          ? <span className={new Date(p.expired_at) < new Date() ? "text-red-600 font-semibold" : "text-gray-500"}>
                              {formatDate(p.expired_at)}
                            </span>
                          : <span className="text-gray-300">-</span>}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2 justify-end">
                          {p.pdf_path && (
                            p.status === "active"
                              ? <a href={`${BACKEND}${p.pdf_path}`} target="_blank" rel="noreferrer"
                                  className="text-xs text-green-700 hover:text-green-900 font-medium border border-green-200 px-2.5 py-1.5 rounded-lg hover:bg-green-50">Cert</a>
                              : <span className="text-xs text-gray-300 font-medium border border-gray-100 px-2.5 py-1.5 rounded-lg cursor-not-allowed">Cert</span>
                          )}
                          {availableActions(p.status).length > 0 && (
                            <button onClick={() => openModal(p)}
                              className="text-xs bg-green-900 hover:bg-green-800 text-white px-3 py-1.5 rounded-lg font-semibold">
                              Review
                            </button>
                          )}
                          <button onClick={() => navigate(`/products/${p.id}`)}
                            className="text-xs text-gray-600 hover:text-gray-900 px-2.5 py-1.5 rounded-lg border border-gray-200">
                            Details
                          </button>
                          <button onClick={() => openDeleteModal(p)}
                            className="text-xs text-red-400 hover:text-red-600 px-2 py-1.5 rounded-lg border border-red-100 hover:border-red-300">
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {pagination.pages > 1 && (
            <div className="border-t border-gray-100 px-4 py-3 flex items-center justify-between">
              <p className="text-gray-400 text-xs">{products.length} of {pagination.total} products</p>
              <div className="flex gap-1">
                {Array.from({ length: Math.min(pagination.pages, 10) }, (_, i) => i + 1).map(p => (
                  <button key={p} onClick={() => load(p)}
                    className={`w-8 h-8 rounded-lg text-xs font-medium ${
                      p === pagination.page ? "bg-green-900 text-white" : "text-gray-600 hover:bg-gray-100"
                    }`}>{p}</button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Delete Modal */}
      {deleteModal && deleteTarget && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm">
            <div className="bg-red-700 rounded-t-2xl px-6 py-4">
              <h2 className="text-white font-bold text-base">Delete Product</h2>
              <p className="text-red-200 text-sm mt-0.5 truncate">{deleteTarget.name}</p>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-sm text-gray-600">This action is <span className="font-semibold text-red-600">permanent</span>.</p>
              <textarea value={deleteNote} onChange={e => setDeleteNote(e.target.value)} rows={3}
                className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-500 resize-none"
                placeholder="State the reason for deletion..." />
              {deleteErr && <p className="text-sm text-red-600 bg-red-50 border border-red-100 px-3 py-2.5 rounded-xl">{deleteErr}</p>}
            </div>
            <div className="px-6 pb-6 flex gap-3">
              <button onClick={() => setDeleteModal(false)} className="flex-1 border border-gray-200 text-gray-600 py-2.5 rounded-xl text-sm font-medium">Cancel</button>
              <button onClick={submitDelete} disabled={deleting} className="flex-1 bg-red-600 hover:bg-red-700 text-white py-2.5 rounded-xl text-sm font-semibold disabled:opacity-50">
                {deleting ? "Deleting..." : "Delete Permanently"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Review Modal */}
      {modal && selected && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto">
            <div className="bg-green-900 rounded-t-2xl px-6 py-4">
              <h2 className="text-white font-bold text-base">Review Product</h2>
              <p className="text-green-300 text-sm mt-0.5 truncate">{selected.name}</p>
            </div>

            <div className="p-6 space-y-4">
              {/* Product info */}
              <div className="bg-gray-50 rounded-xl p-4 text-sm space-y-2.5">
                {[
                  ["Brand",        selected.brand],
                  ["Category",     selected.category],
                  ["Manufacturer", selected.manufacturer],
                  ["Submitter",    selected.user_name],
                  ["Status",       <StatusBadge key="s" status={selected.status} />],
                ].map(([label, value]) => (
                  <div key={label} className="flex items-center justify-between">
                    <span className="text-gray-400 text-xs">{label}</span>
                    <span className="font-medium text-xs text-right">{value}</span>
                  </div>
                ))}
                {selected.validity_years != null && (
                  <div className="flex items-center justify-between pt-2 mt-2 border-t border-gray-200">
                    <span className="text-gray-500 text-xs font-medium">Requested Validity</span>
                    <span className="bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold px-2.5 py-1 rounded-lg">
                      {selected.validity_years === 0 ? "10s (demo)" : `${selected.validity_years}yr`} requested
                    </span>
                  </div>
                )}
              </div>

              {/* In-progress */}
              {isApproveInProgress && (
                <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
                  <div className="flex items-center gap-3 mb-2">
                    <div className="w-5 h-5 border-2 border-blue-600 border-t-transparent rounded-full animate-spin shrink-0" />
                    <p className="text-sm font-semibold text-blue-800">
                      {approveStep === "preparing"  && "Preparing..."}
                      {approveStep === "metamask"   && "Waiting for MetaMask..."}
                      {approveStep === "confirming" && "Confirming on Sepolia..."}
                      {approveStep === "finalizing" && "Issuing certificate..."}
                    </p>
                  </div>
                  <p className="text-xs text-blue-700 ml-8">{approveStatus}</p>
                  {approveTxHash && (
                    <a href={`${ETHERSCAN}/tx/${approveTxHash}`} target="_blank" rel="noreferrer"
                      className="ml-8 mt-2 text-xs text-blue-600 hover:underline font-mono block truncate">
                      {approveTxHash}
                    </a>
                  )}
                </div>
              )}

              {/* Done */}
              {approveStep === "done" && (
                <div className="bg-green-50 border border-green-200 rounded-xl p-4">
                  <p className="text-sm font-semibold text-green-800 mb-2">Certificate issued on Sepolia.</p>
                  {approveTxHash && (
                    <a href={`${ETHERSCAN}/tx/${approveTxHash}`} target="_blank" rel="noreferrer"
                      className="text-xs text-green-700 hover:underline font-mono break-all block">
                      TX: {approveTxHash}
                    </a>
                  )}
                </div>
              )}

              {/* Error */}
              {approveStep === "error" && (
                <div className="bg-red-50 border border-red-200 rounded-xl p-4">
                  <p className="text-sm font-semibold text-red-800 mb-1">Approval failed</p>
                  <p className="text-xs text-red-700 whitespace-pre-wrap">{approveError}</p>
                </div>
              )}

              {/* Form */}
              {approveStep === "idle" && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Select Action</label>
                    <div className="space-y-2">
                      {availableActions(selected.status).map(a => (
                        <button key={a} onClick={() => setAction(a)}
                          className={`w-full text-left px-4 py-3 rounded-xl border-2 text-sm font-medium transition-all ${
                            action === a
                              ? a === "approve" ? "border-green-500 bg-green-50 text-green-800"
                              : a === "reject"  ? "border-red-400 bg-red-50 text-red-800"
                              : "border-blue-400 bg-blue-50 text-blue-800"
                              : "border-gray-200 text-gray-700 hover:border-gray-300 hover:bg-gray-50"
                          }`}
                        >
                          <div className="font-semibold">
                            {a === "approve"      && "Approve - Issue Certificate"}
                            {a === "reject"       && "Reject Submission"}
                            {a === "start_review" && "Start Review Process"}
                          </div>
                          <div className={`text-xs mt-0.5 font-normal ${action === a ? "opacity-80" : "text-gray-400"}`}>
                            {a === "approve"      && "Signs on Sepolia via MetaMask, then issues certificate"}
                            {a === "reject"       && "Submitter will be notified with your note"}
                            {a === "start_review" && "Move product to under review status"}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {action === "approve" && (
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">
                        Certificate Validity
                        <span className="text-orange-500 font-bold ml-1 text-xs">[10s = DEMO]</span>
                      </label>
                      <div className="grid grid-cols-5 gap-2">
                        {VALIDITY_OPTIONS.map(({ label, value, demo }) => (
                          <button key={value} type="button" onClick={() => setValiditySeconds(value)}
                            className={`py-2 rounded-xl border-2 text-sm font-semibold transition-all ${
                              validitySeconds === value
                                ? demo ? "border-orange-400 bg-orange-50 text-orange-800"
                                       : "border-green-600 bg-green-50 text-green-800"
                                : "border-gray-200 text-gray-500 hover:border-gray-300"
                            }`}>{label}</button>
                        ))}
                      </div>
                      <p className="text-xs mt-1.5 text-gray-400">
                        {validitySeconds === 10
                          ? "DEMO: certificate expires in 10 seconds."
                          : `Certificate valid for ${selectedValidityLabel} from approval date.`}
                      </p>
                      <div className="mt-3 bg-blue-50 border border-blue-200 rounded-xl px-4 py-3 text-xs text-blue-800">
                        <p className="font-semibold mb-1">MetaMask required</p>
                        <p>Clicking Approve will open MetaMask. Ensure Account 1 (deployer) is active and on Sepolia.</p>
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">
                      Note <span className="text-red-500">*</span>
                      <span className="text-xs font-normal text-gray-400 ml-1">(visible to submitter)</span>
                    </label>
                    <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={3}
                      className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-700 resize-none bg-gray-50 focus:bg-white"
                      placeholder="Provide a clear note about this decision..." />
                  </div>

                  {actionErr && (
                    <p className="text-sm text-red-600 bg-red-50 border border-red-100 px-3 py-2.5 rounded-xl">{actionErr}</p>
                  )}
                </>
              )}
            </div>

            <div className="px-6 pb-6 flex gap-3">
              <button onClick={closeModal} disabled={isApproveInProgress}
                className="flex-1 border border-gray-200 text-gray-600 py-2.5 rounded-xl text-sm font-medium hover:bg-gray-50 disabled:opacity-40">
                {approveStep === "done" ? "Close" : "Cancel"}
              </button>

              {approveStep === "idle" && (
                <button onClick={handleSubmit} disabled={!action}
                  className={`flex-1 py-2.5 rounded-xl text-sm font-semibold text-white disabled:opacity-50 ${
                    action === "approve" ? "bg-green-800 hover:bg-green-700"
                    : action === "reject" ? "bg-red-600 hover:bg-red-500"
                    : "bg-blue-700 hover:bg-blue-600"
                  }`}>
                  {action === "approve"      ? "Approve & Issue Certificate"
                  : action === "reject"       ? "Reject"
                  : action === "start_review" ? "Start Review"
                  : "Submit"}
                </button>
              )}

              {approveStep === "error" && (
                <button onClick={() => { setApproveStep("idle"); setApproveError(""); }}
                  className="flex-1 bg-gray-700 hover:bg-gray-600 text-white py-2.5 rounded-xl text-sm font-semibold">
                  Try Again
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
