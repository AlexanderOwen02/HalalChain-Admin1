const CONFIG = {
  pending:      { label: "Pending",      cls: "bg-amber-50 text-amber-700 border-amber-200"   },
  under_review: { label: "Under Review", cls: "bg-blue-50 text-blue-700 border-blue-200"      },
  approving:    { label: "Approving",    cls: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  active:       { label: "Active",       cls: "bg-green-50 text-green-700 border-green-200"   },
  rejected:     { label: "Rejected",     cls: "bg-red-50 text-red-700 border-red-200"         },
  expired:      { label: "Expired",      cls: "bg-gray-100 text-gray-600 border-gray-200"     },
  resubmitted:  { label: "Resubmitted",  cls: "bg-purple-50 text-purple-700 border-purple-200"},
};

export default function StatusBadge({ status, size = "sm" }) {
  const cfg = CONFIG[status] || { label: status, cls: "bg-gray-100 text-gray-600 border-gray-200" };
  const sz  = size === "lg" ? "px-3 py-1 text-xs font-semibold" : "px-2.5 py-0.5 text-xs font-medium";
  return (
    <span className={`inline-flex items-center rounded-full border ${cfg.cls} ${sz}`}>
      {cfg.label}
    </span>
  );
}
