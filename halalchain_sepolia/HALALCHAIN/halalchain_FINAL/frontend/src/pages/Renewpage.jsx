import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import Navbar from "../components/Navbar";
import { productAPI } from "../utils/api";
import { CATEGORY_OPTIONS, getCategoryLabel } from "../utils/ui";

const VALIDITY_OPTIONS = [
  { label: "10s", value: 10 },
  { label: "2yr", value: 2 * 365 * 24 * 3600 },
  { label: "3yr", value: 3 * 365 * 24 * 3600 },
  { label: "4yr", value: 4 * 365 * 24 * 3600 },
  { label: "5yr", value: 5 * 365 * 24 * 3600 },
];

export default function RenewPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [step, setStep] = useState(1);
  const [renewalNote, setRenewalNote] = useState("");
  const [formErr, setFormErr] = useState("");
  const [form, setForm] = useState({
    name: "",
    brand: "",
    category: "",
    manufacturer: "",
    description: "",
    ingredients: "",
    country_code: "ID",
    validity_years: 10,
  });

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
        const current = data.data;
        setProduct(current);
        setForm({
          name: current.name || "",
          brand: current.brand || "",
          category: current.category || "",
          manufacturer: current.manufacturer || "",
          description: current.description || "",
          ingredients: current.ingredients || "",
          country_code: current.country_code || "ID",
          validity_years: current.validity_years || 10,
        });
      })
      .catch(() => navigate("/submitter", { replace: true }))
      .finally(() => setLoading(false));
  }, [id]);

  const handleNextStep = () => {
    if (renewalNote.trim().length < 10) {
      setError("Please describe the renewal reason in at least 10 characters.");
      return;
    }

    setError("");
    setStep(2);
  };

  const handleSubmit = async () => {
    if (!form.name.trim() || !form.brand.trim() || !form.category || !form.manufacturer.trim()) {
      setFormErr("Name, brand, category, and manufacturer are required.");
      return;
    }

    setFormErr("");
    setSubmitting(true);

    try {
      await productAPI.renew(id, {
        renewal_note: renewalNote.trim(),
        name: form.name.trim(),
        brand: form.brand.trim(),
        category: form.category,
        manufacturer: form.manufacturer.trim(),
        description: form.description.trim(),
        ingredients: form.ingredients.trim(),
        country_code: form.country_code.trim(),
        validity_years: parseInt(form.validity_years, 10),
      });
      navigate("/submitter", { state: { toast: "Renewal submitted. Awaiting admin review." } });
    } catch (err) {
      setFormErr(err.response?.data?.message || "Renewal failed. Please try again.");
      setSubmitting(false);
    }
  };

  const selectedLabel = VALIDITY_OPTIONS.find((option) => option.value === form.validity_years)?.label || form.validity_years;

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

        <div className="flex items-center gap-3 mb-6">
          {[1, 2].map((currentStep) => (
            <div key={currentStep} className="flex items-center gap-2">
              <div
                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                  step === currentStep ? "bg-amber-500 text-white" : step > currentStep ? "bg-green-600 text-white" : "bg-gray-200 text-gray-500"
                }`}
              >
                {step > currentStep ? "OK" : currentStep}
              </div>
              <span className={`text-xs font-medium ${step === currentStep ? "text-gray-800" : "text-gray-400"}`}>
                {currentStep === 1 ? "Renewal Note" : "Update Product"}
              </span>
              {currentStep < 2 && <div className={`w-8 h-px ${step > 1 ? "bg-green-500" : "bg-gray-200"}`} />}
            </div>
          ))}
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="bg-gradient-to-r from-amber-500 to-orange-400 px-6 py-5">
            <p className="text-amber-100 text-xs font-semibold uppercase tracking-widest mb-1">Renew Certificate</p>
            <h1 className="text-white font-bold text-xl">{product?.name}</h1>
            <p className="text-amber-100 text-sm mt-0.5">{product?.brand} · {getCategoryLabel(product?.category)}</p>
          </div>

          <div className="p-6 space-y-5">
            {step === 1 && (
              <>
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
                  <p className="text-sm font-semibold text-amber-800 mb-1">Before renewing:</p>
                  <ul className="text-xs text-amber-700 space-y-1 list-disc list-inside">
                    <li>Make sure the product information is still accurate and up to date.</li>
                    <li>Write a short note explaining why this certificate should be renewed.</li>
                  </ul>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Renewal reason <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    value={renewalNote}
                    onChange={(event) => {
                      setRenewalNote(event.target.value);
                      setError("");
                    }}
                    rows={5}
                    placeholder="Example: The certificate has expired, the product is still in production, and the formulation has not changed."
                    className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400 bg-gray-50 focus:bg-white resize-none transition-colors"
                  />
                  <div className="flex justify-between items-center mt-1.5">
                    <span className="text-xs text-red-500">{error}</span>
                    <span className={`text-xs font-medium ${renewalNote.length >= 10 ? "text-green-600" : "text-gray-400"}`}>
                      {renewalNote.length} / 10 min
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
                    disabled={renewalNote.length < 10}
                    className="flex-1 bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-white py-3 rounded-xl text-sm font-semibold transition-colors"
                  >
                    Next: Update Product
                  </button>
                </div>
              </>
            )}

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
                      onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                      placeholder="e.g. Premium Cooking Oil"
                      className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400 bg-gray-50 focus:bg-white transition-colors"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1.5">
                      Brand <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={form.brand}
                      onChange={(event) => setForm((current) => ({ ...current, brand: event.target.value }))}
                      placeholder="Brand name"
                      className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400 bg-gray-50 focus:bg-white transition-colors"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1.5">
                      Category <span className="text-red-500">*</span>
                    </label>
                    <select
                      value={form.category}
                      onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))}
                      className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400 bg-gray-50 focus:bg-white transition-colors"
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
                    <label className="block text-xs font-semibold text-gray-600 mb-1.5">Country Code</label>
                    <input
                      type="text"
                      value={form.country_code}
                      onChange={(event) => setForm((current) => ({ ...current, country_code: event.target.value.toUpperCase() }))}
                      maxLength={2}
                      className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400 bg-gray-50 focus:bg-white transition-colors"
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
                    onChange={(event) => setForm((current) => ({ ...current, manufacturer: event.target.value }))}
                    placeholder="Manufacturer or producer name"
                    className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400 bg-gray-50 focus:bg-white transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1.5">Description</label>
                  <textarea
                    value={form.description}
                    onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
                    rows={3}
                    placeholder="Product description"
                    className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400 bg-gray-50 focus:bg-white resize-none transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-1.5">Ingredients</label>
                  <textarea
                    value={form.ingredients}
                    onChange={(event) => setForm((current) => ({ ...current, ingredients: event.target.value }))}
                    rows={3}
                    placeholder="List of ingredients"
                    className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400 bg-gray-50 focus:bg-white resize-none transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-600 mb-2">Requested Certificate Validity</label>
                  <div className="grid grid-cols-5 gap-2">
                    {VALIDITY_OPTIONS.map(({ label, value }) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setForm((current) => ({ ...current, validity_years: value }))}
                        className={`py-2 rounded-xl border-2 text-sm font-semibold transition-all ${
                          form.validity_years === value
                            ? "border-amber-500 bg-amber-50 text-amber-700"
                            : "border-gray-200 text-gray-500 hover:border-gray-300"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-gray-400 mt-1.5">
                    You are requesting a {selectedLabel} certificate. The final duration will be decided by the reviewing admin.
                  </p>
                </div>

                {formErr && <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-sm">{formErr}</div>}

                <div className="flex gap-3 pt-1">
                  <button
                    onClick={() => {
                      setStep(1);
                      setFormErr("");
                    }}
                    className="flex-1 border border-gray-200 text-gray-600 py-3 rounded-xl text-sm font-medium hover:bg-gray-50 transition-colors"
                  >
                    Back
                  </button>
                  <button
                    onClick={handleSubmit}
                    disabled={submitting}
                    className="flex-1 bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-white py-3 rounded-xl text-sm font-semibold transition-colors"
                  >
                    {submitting ? "Submitting..." : "Submit Renewal"}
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
