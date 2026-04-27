import { useState, useEffect, useCallback } from "react";
import Navbar from "../components/Navbar";
import BackButton from "../components/BackButton";
import { reportAPI } from "../utils/api";
import { formatDate } from "../utils/ui";

const STATUS_TABS = [
  { key: "all", label: "All" },
  { key: "pending", label: "Pending" },
  { key: "approved", label: "Issue Confirmed" },
  { key: "rejected", label: "Dismissed" },
];

const ACTION_OPTIONS = [
  {
    value: "approved",
    label: "Approve - Issue Found (product will require resubmission)",
    cls: "border-green-400 bg-green-50 text-green-800",
  },
  {
    value: "rejected",
    label: "Reject - No Issue Found (report dismissed)",
    cls: "border-red-400 bg-red-50 text-red-800",
  },
];

function StatusPill({ status }) {
  const styles = {
    pending: "bg-amber-50 text-amber-700 border-amber-200",
    approved: "bg-orange-50 text-orange-700 border-orange-200",
    rejected: "bg-red-50 text-red-700 border-red-200",
  };

  const labels = {
    pending: "Pending",
    approved: "Issue Confirmed",
    rejected: "Dismissed",
  };

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${styles[status] || "bg-gray-100 text-gray-600 border-gray-200"}`}>
      {labels[status] || status.replace(/_/g, " ")}
    </span>
  );
}

export default function AdminReports() {
  const [tab, setTab] = useState("pending");
  const [reports, setReports] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, pages: 1, page: 1 });
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [modal, setModal] = useState(false);
  const [action, setAction] = useState("");
  const [adminNote, setAdminNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [actionErr, setActionErr] = useState("");
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = "success") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  }, []);

  const load = useCallback(async (page = 1) => {
    setLoading(true);
    try {
      const params = { page, limit: 15 };
      if (tab !== "all") params.status = tab;
      const { data } = await reportAPI.list(params);
      setReports(data.data);
      setPagination(data.pagination);
    } catch {
      setReports([]);
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    load();
  }, [load]);

  const openModal = (report) => {
    setSelected(report);
    setAction("");
    setAdminNote("");
    setActionErr("");
    setModal(true);
  };

  const submitAction = async () => {
    if (!action) {
      setActionErr("Please select an action.");
      return;
    }
    if (!adminNote.trim()) {
      setActionErr("Admin note is required.");
      return;
    }

    setSubmitting(true);
    setActionErr("");

    try {
      await reportAPI.action(selected.id, { status: action, admin_note: adminNote });
      setModal(false);
      load();
      showToast("Report updated successfully.");
    } catch (err) {
      setActionErr(err.response?.data?.message || "Action failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const counts = { pending: 0, approved: 0, rejected: 0, resubmission_requested: 0 };
  reports.forEach((report) => {
    if (counts[report.status] !== undefined) counts[report.status] += 1;
  });

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />

      {toast && (
        <div className={`fixed top-4 right-4 z-50 px-4 py-3 rounded-xl shadow-lg text-sm font-medium ${
          toast.type === "success" ? "bg-green-800 text-white" : "bg-red-600 text-white"
        }`}>
          {toast.message}
        </div>
      )}

      <div className="max-w-5xl mx-auto px-4 py-6">
        <div className="mb-6">
          <BackButton fallback="/admin" label="Back" className="text-gray-500 hover:text-gray-800 text-sm font-medium mb-3" />
          <h1 className="text-xl font-bold text-gray-900">Reports</h1>
          <p className="text-gray-500 text-sm mt-0.5">Review product integrity reports submitted by users.</p>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-6">
          {[
            { key: "pending", label: "Pending Review", cls: "border-l-amber-400" },
            { key: "approved", label: "Issue Confirmed", cls: "border-l-orange-400" },
            { key: "rejected", label: "Report Dismissed", cls: "border-l-red-400" },
          ].map(({ key, label, cls }) => (
            <div key={key} className={`bg-white rounded-2xl border border-gray-100 border-l-4 ${cls} p-4 shadow-sm`}>
              <p className="text-xs text-gray-400 font-medium">{label}</p>
              <p className="text-2xl font-bold text-gray-900 mt-1">{pagination.total > 0 && tab === key ? pagination.total : counts[key]}</p>
            </div>
          ))}
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
          <div className="border-b border-gray-100 px-4 py-3 flex gap-1 flex-wrap">
            {STATUS_TABS.map((statusTab) => (
              <button
                key={statusTab.key}
                onClick={() => setTab(statusTab.key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                  tab === statusTab.key ? "bg-green-900 text-white" : "text-gray-600 hover:bg-gray-100"
                }`}
              >
                {statusTab.label}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="py-20 flex justify-center">
              <div className="w-7 h-7 border-[3px] border-green-700 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : reports.length === 0 ? (
            <div className="py-16 text-center">
              <p className="text-gray-400 text-sm">No reports found.</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-50">
              {reports.map((report) => (
                <div key={report.id} className="p-4 hover:bg-gray-50/50 transition-colors">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-gray-900 text-sm">{report.product_name}</span>
                        {report.product_code && (
                          <code className="text-xs bg-green-50 text-green-800 px-2 py-0.5 rounded-lg font-mono border border-green-100">
                            {report.product_code}
                          </code>
                        )}
                      </div>
                      <p className="text-xs text-gray-400 mt-0.5">
                        Reported by <span className="font-medium text-gray-500">{report.user_name}</span> · {report.user_email}
                      </p>
                      <p className="text-sm text-gray-700 mt-2 leading-relaxed">{report.message}</p>
                      {report.admin_note && (
                        <div className="mt-2 bg-blue-50 border border-blue-100 rounded-xl px-3 py-2">
                          <p className="text-xs font-semibold text-blue-700">Admin note:</p>
                          <p className="text-xs text-blue-600 mt-0.5">{report.admin_note}</p>
                          {report.reviewed_by_name && (
                            <p className="text-xs text-blue-400 mt-1">
                              by {report.reviewed_by_name} · {formatDate(report.reviewed_at)}
                            </p>
                          )}
                        </div>
                      )}
                      <p className="text-xs text-gray-400 mt-2">
                        {formatDate(report.created_at, { day: "2-digit", month: "long", year: "numeric" })}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <StatusPill status={report.status} />
                      {report.status === "pending" && (
                        <button
                          onClick={() => openModal(report)}
                          className="text-xs bg-green-900 hover:bg-green-800 text-white px-3 py-1.5 rounded-lg font-semibold transition-colors"
                        >
                          Respond
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {pagination.pages > 1 && (
            <div className="border-t border-gray-100 px-4 py-3 flex items-center justify-between">
              <p className="text-gray-400 text-xs">{pagination.total} total reports</p>
              <div className="flex gap-1">
                {Array.from({ length: Math.min(pagination.pages, 10) }, (_, index) => index + 1).map((page) => (
                  <button
                    key={page}
                    onClick={() => load(page)}
                    className={`w-8 h-8 rounded-lg text-xs font-medium transition-colors ${
                      page === pagination.page ? "bg-green-900 text-white" : "text-gray-600 hover:bg-gray-100"
                    }`}
                  >
                    {page}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {modal && selected && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md">
            <div className="bg-green-900 rounded-t-2xl px-6 py-4">
              <h2 className="text-white font-bold text-base">Respond to Report</h2>
              <p className="text-green-300 text-sm mt-0.5 truncate">{selected.product_name}</p>
            </div>

            <div className="p-6 space-y-4">
              <div className="bg-gray-50 rounded-xl p-4">
                <p className="text-xs font-semibold text-gray-500 mb-1">Report from {selected.user_name}</p>
                <p className="text-sm text-gray-700">{selected.message}</p>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Action</label>
                <div className="space-y-2">
                  {ACTION_OPTIONS.map((option) => (
                    <button
                      key={option.value}
                      onClick={() => setAction(option.value)}
                      className={`w-full text-left px-4 py-3 rounded-xl border-2 text-sm font-medium transition-all ${
                        action === option.value ? option.cls : "border-gray-200 text-gray-700 hover:border-gray-300 hover:bg-gray-50"
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  Admin Note <span className="text-red-500">*</span>
                </label>
                <textarea
                  value={adminNote}
                  onChange={(event) => setAdminNote(event.target.value)}
                  rows={3}
                  className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-700 resize-none bg-gray-50 focus:bg-white"
                  placeholder="Explain your decision to the submitter..."
                />
              </div>

              {actionErr && <p className="text-sm text-red-600 bg-red-50 border border-red-100 px-3 py-2.5 rounded-xl">{actionErr}</p>}
            </div>

            <div className="px-6 pb-6 flex gap-3">
              <button
                onClick={() => setModal(false)}
                className="flex-1 border border-gray-200 text-gray-600 py-2.5 rounded-xl text-sm font-medium hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={submitAction}
                disabled={submitting || !action}
                className="flex-1 bg-green-900 hover:bg-green-800 text-white py-2.5 rounded-xl text-sm font-semibold disabled:opacity-50 transition-colors"
              >
                {submitting ? (
                  <span className="flex items-center justify-center gap-2">
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Saving...
                  </span>
                ) : (
                  "Submit Response"
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
