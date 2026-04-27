import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import Navbar from "../components/Navbar";
import { productAPI } from "../utils/api";
import { CATEGORY_OPTIONS } from "../utils/ui";

export default function ResubmitPage() {
  const { id }   = useParams();
  const navigate = useNavigate();

  const [product,    setProduct]    = useState(null);
  const [loading,    setLoading]    = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error,      setError]      = useState("");
  const [step,       setStep]       = useState(1);

  const [changeLog, setChangeLog] = useState("");
  const [form, setForm] = useState({
    name: "", brand: "", category: "", manufacturer: "",
    description: "", ingredients: "", country_code: "ID", validity_years: 2,
  });
  const [formErr, setFormErr] = useState("");

  const goBack = () => {
    const historyIndex = window.history.state?.idx ?? 0;
    if (historyIndex > 0) {
      navigate(-1);
      return;
    }
    navigate("/submitter", { replace: true });
  };

  useEffect(() => {
    productAPI.get(id)
      .then(({ data }) => {
        const p = data.data;
        setProduct(p);
        setForm({
          name:           p.name         || "",
          brand:          p.brand        || "",
          category:       p.category     || "",
          manufacturer:   p.manufacturer || "",
          description:    p.description  || "",
          ingredients:    p.ingredients  || "",
          country_code:   p.country_code || "ID",
          validity_years: p.validity_years || 2,
        });
      })
      .catch(() => navigate("/submitter", { replace: true }))
      .finally(() => setLoading(false));
  }, [id]);

  const handleNextStep = () => {
    if (changeLog.trim().length < 20) {
      return setError("Please describe your changes (min. 20 characters).");
    }
    setError("");
    setStep(2);
  };

  const handleSubmit = async () => {
    if (!form.name.trim() || !form.brand.trim() || !form.category || !form.manufacturer.trim()) {
      return setFormErr("Name, brand, category, and manufacturer are required.");
    }
    setFormErr("");
    setSubmitting(true);
    try {
      await productAPI.resubmit(id, {
        change_log:     changeLog.trim(),
        name:           form.name.trim(),
        brand:          form.brand.trim(),
        category:       form.category,
        manufacturer:   form.manufacturer.trim(),
        description:    form.description.trim(),
        ingredients:    form.ingredients.trim(),
        country_code:   form.country_code.trim(),
        validity_years: parseInt(form.validity_years, 10),
      });
      navigate("/submitter", { state: { toast: "Product resubmitted successfully." } });
    } catch (err) {
      setFormErr(err.response?.data?.message || "Resubmit failed. Please try again.");
      setSubmitting(false);
    }
  };

  if (loading) return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="flex items-center justify-center py-32">
        <div className="w-8 h-8 border-[3px] border-green-700 border-t-transparent rounded-full animate-spin" />
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <div className="max-w-2xl mx-auto px-4 py-10">

        <button
          onClick={() => (step === 2 ? setStep(1) : goBack())}
          className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800 mb-6 transition-colors"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          {step === 2 ? "Back to Previous Step" : "Back"}
        </button>

        {/* Step indicator */}
        <div className="flex items-center gap-3 mb-6">
          {[1, 2].map(s => (
            <div key={s} className="flex items-center gap-2">
              <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                step === s ? "bg-blue-600 text-white" : step > s ? "bg-green-600 text-white" : "bg-gray-200 text-gray-500"
              }`}>{step > s ? "✓" : s}</div>
              <span className={`text-xs font-medium ${step === s ? "text-gray-800" : "text-gray-400"}`}>
                {s === 1 ? "Describe Changes" : "Edit Product"}
              </span>
              {s < 2 && <div className={`w-8 h-px ${step > 1 ? "bg-green-500" : "bg-gray-200"}`} />}
            </div>
          ))}
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          {/* Header */}
          <div className="bg-gradient-to-r from-blue-600 to-blue-500 px-6 py-5">
            <p className="text-blue-200 text-xs font-semibold uppercase tracking-widest mb-1">Resubmit Product</p>
            <h1 className="text-white font-bold text-xl">{product?.name}</h1>
            <p className="text-blue-200 text-sm mt-0.5">{product?.brand} · {product?.category}</p>
          </div>

          <div className="p-6 space-y-5">

            {/* ── Step 1: Change Log ── */}
            {step === 1 && (
              <>
                {product?.rejection_note && (
                  <div className="bg-red-50 border border-red-200 rounded-xl p-4">
                    <p className="text-xs font-bold text-red-700 uppercase tracking-wide mb-1.5">Rejection Reason</p>
                    <p className="text-sm text-red-700 leading-relaxed">{product.rejection_note}</p>
                  </div>
                )}

                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
                  <p className="text-sm font-semibold text-amber-800 mb-1">Before resubmitting:</p>
                  <ul className="text-xs text-amber-700 space-y-1 list-disc list-inside">
                    <li>Make sure you have addressed all issues mentioned in the rejection reason</li>
                    <li>Provide a clear description of what you changed</li>
                  </ul>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    What did you change? <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    value={changeLog}
                    onChange={e => { setChangeLog(e.target.value); setError(""); }}
                    rows={5}
                    placeholder="Describe the changes you made to address the rejection reason..."
                    className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-gray-50 focus:bg-white resize-none transition-colors"
                  />
                  <div className="flex justify-between items-center mt-1.5">
                    <span className="text-xs text-red-500">{error}</span>
                    <span className={`text-xs font-medium ${changeLog.length >= 20 ? "text-green-600" : "text-gray-400"}`}>
                      {changeLog.length} / 20 min
                    </span>
                  </div>
                </div>

                <div className="flex gap-3 pt-1">
                  <button
                    onClick={goBack}
                    className="flex-1 border border-gray-200 text-gray-600 py-3 rounded-xl text-sm font-medium hover:bg-gray-50 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleNextStep}
                    disabled={changeLog.length < 20}
                    className="flex-1 bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white py-3 rounded-xl text-sm font-semibold transition-colors"
                  >
                    Next: Edit Product
                  </button>
                </div>
              </>
            )}

            {/* ── Step 2: Edit Product Fields ── */}
            {step === 2 && (
              <>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1.5">
                      Product Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={form.name}
                      onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                      placeholder="e.g. Premium Cooking Oil"
                      className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-gray-50 focus:bg-white transition-colors"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1.5">
                      Brand <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={form.brand}
                      onChange={e => setForm(f => ({ ...f, brand: e.target.value }))}
                      placeholder="Brand name"
                      className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-gray-50 focus:bg-white transition-colors"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1.5">
                      Category <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={form.category}
                      onChange={e => setForm(f => ({ ...f, category: e.target.value }))}
                      className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-gray-50 focus:bg-white transition-colors"
                    >
                      <option value="">Select category</option>
                      {CATEGORY_OPTIONS.map(category => (
                        <option key={category.value} value={category.value}>
                          {category.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1.5">Country Code</label>
                    <input
                      type="text"
                      value={form.country_code}
                      onChange={e => setForm(f => ({ ...f, country_code: e.target.value.toUpperCase() }))}
                      maxLength={2}
                      className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-gray-50 focus:bg-white transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1.5">
                    Manufacturer <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={form.manufacturer}
                    onChange={e => setForm(f => ({ ...f, manufacturer: e.target.value }))}
                    placeholder="Manufacturer or producer name"
                    className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-gray-50 focus:bg-white transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1.5">Description</label>
                  <textarea
                    value={form.description}
                    onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                    rows={3}
                    placeholder="Product description"
                    className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-gray-50 focus:bg-white resize-none transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1.5">Ingredients</label>
                  <textarea
                    value={form.ingredients}
                    onChange={e => setForm(f => ({ ...f, ingredients: e.target.value }))}
                    rows={3}
                    placeholder="List of ingredients"
                    className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-gray-50 focus:bg-white resize-none transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-2">
                    Requested Certificate Validity
                  </label>
                  <div className="flex gap-2">
                    {[1, 2, 3, 4, 5].map(y => (
                      <button
                        key={y}
                        type="button"
                        onClick={() => setForm(f => ({ ...f, validity_years: y }))}
                        className={`flex-1 py-2 rounded-xl text-sm font-semibold border transition-colors ${
                          form.validity_years === y
                            ? "border-green-700 text-green-800 bg-green-50"
                            : "border-gray-200 text-gray-500 hover:border-gray-300"
                        }`}
                      >
                        {y}yr
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-gray-400 mt-1.5">
                    You are requesting a {form.validity_years}-year certificate. Final duration is set by the reviewing admin.
                  </p>
                </div>

                {formErr && (
                  <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-sm">
                    {formErr}
                  </div>
                )}

                <div className="flex gap-3 pt-1">
                  <button
                    onClick={() => { setStep(1); setFormErr(""); }}
                    className="flex-1 border border-gray-200 text-gray-600 py-3 rounded-xl text-sm font-medium hover:bg-gray-50 transition-colors"
                  >
                    Back
                  </button>
                  <button
                    onClick={handleSubmit}
                    disabled={submitting}
                    className="flex-1 bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white py-3 rounded-xl text-sm font-semibold transition-colors"
                  >
                    {submitting ? "Submitting..." : "Resubmit Product"}
                  </button>
                </div>
              </>
            )}

          </div>
        </div>
      </div>
    </div>
  );
}
