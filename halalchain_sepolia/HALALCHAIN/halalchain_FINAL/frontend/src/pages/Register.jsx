import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import BackButton from "../components/BackButton";
import { useAuth } from "../context/AuthContext";
import { authAPI } from "../utils/api";

export default function Register() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: "", email: "", password: "", confirm: "", organization: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handle = async (event) => {
    event.preventDefault();
    if (form.password.length < 8) return setError("Password must be at least 8 characters.");
    if (form.password !== form.confirm) return setError("Passwords do not match.");

    setError("");
    setLoading(true);

    try {
      const { name, email, password, organization } = form;
      await authAPI.register({ name, email, password, organization });
      await login(email, password);
      navigate("/submitter");
    } catch (err) {
      setError(err.response?.data?.message || "Registration failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-green-50 flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="mb-4">
          <BackButton
            fallback="/"
            label="Back"
            className="text-gray-500 hover:text-gray-800 text-sm font-medium"
          />
        </div>

        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-green-900 mb-4 shadow-lg">
            <span className="text-yellow-400 font-bold text-2xl">HC</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">HalalChain</h1>
          <p className="text-sm text-gray-500 mt-1">Create a submitter account</p>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-7">
          <h2 className="text-base font-semibold text-gray-800 mb-5">Create account</h2>

          <form onSubmit={handle} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Full name</label>
              <input
                type="text"
                value={form.name}
                onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-700 bg-gray-50 focus:bg-white transition-all"
                placeholder="Your full name"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Email address</label>
              <input
                type="email"
                value={form.email}
                onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))}
                className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-700 bg-gray-50 focus:bg-white transition-all"
                placeholder="you@example.com"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Password</label>
              <input
                type="password"
                value={form.password}
                onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))}
                className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-700 bg-gray-50 focus:bg-white transition-all"
                placeholder="Minimum 8 characters"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Confirm password</label>
              <input
                type="password"
                value={form.confirm}
                onChange={(event) => setForm((current) => ({ ...current, confirm: event.target.value }))}
                className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-700 bg-gray-50 focus:bg-white transition-all"
                placeholder="Re-enter password"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                Organization <span className="text-gray-400 font-normal">(optional)</span>
              </label>
              <input
                type="text"
                value={form.organization}
                onChange={(event) => setForm((current) => ({ ...current, organization: event.target.value }))}
                className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-700 bg-gray-50 focus:bg-white transition-all"
                placeholder="Company or organization name"
              />
            </div>

            {error && <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-3.5 py-2.5 rounded-xl">{error}</div>}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-green-900 hover:bg-green-800 active:bg-green-950 text-white font-medium py-2.5 rounded-xl text-sm transition-colors disabled:opacity-60 shadow-sm"
            >
              {loading ? "Creating account..." : "Create Account"}
            </button>
          </form>

          <p className="text-center text-sm text-gray-500 mt-5">
            Already have an account?{" "}
            <Link to="/login" className="text-green-700 hover:text-green-900 font-medium">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
