import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import BackButton from "../components/BackButton";
import { useAuth } from "../context/AuthContext";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handle = async (event) => {
    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      const user = await login(form.email, form.password);
      navigate(user.role === "admin" ? "/admin" : "/submitter");
    } catch (err) {
      setError(err.response?.data?.message || "Login failed. Check your credentials.");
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
          <p className="text-sm text-gray-500 mt-1">Halal Product Certification System</p>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-7">
          <h2 className="text-base font-semibold text-gray-800 mb-5">Sign in to your account</h2>

          <form onSubmit={handle} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Email address</label>
              <input
                type="email"
                value={form.email}
                onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))}
                className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-700 focus:border-transparent bg-gray-50 focus:bg-white transition-all"
                placeholder="you@example.com"
                required
                autoComplete="email"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Password</label>
              <input
                type="password"
                value={form.password}
                onChange={(event) => setForm((current) => ({ ...current, password: event.target.value }))}
                className="w-full border border-gray-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-green-700 focus:border-transparent bg-gray-50 focus:bg-white transition-all"
                placeholder="Enter your password"
                required
                autoComplete="current-password"
              />
            </div>

            {error && <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-3.5 py-2.5 rounded-xl">{error}</div>}

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-green-900 hover:bg-green-800 active:bg-green-950 text-white font-medium py-2.5 rounded-xl text-sm transition-colors disabled:opacity-60 mt-1 shadow-sm"
            >
              {loading ? "Signing in..." : "Sign In"}
            </button>
          </form>

          <p className="text-center text-sm text-gray-500 mt-5">
            No account?{" "}
            <Link to="/register" className="text-green-700 hover:text-green-900 font-medium">
              Register here
            </Link>
          </p>
        </div>

        <div className="mt-4 bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs text-amber-800">
          <p className="font-semibold mb-2 text-amber-900">Demo Credentials</p>
          <div className="space-y-1">
            <p><span className="font-medium">Admin:</span> admin@halalchain.dev / Admin@123</p>
            <p><span className="font-medium">User:</span> user@halalchain.dev / User@123</p>
          </div>
        </div>
      </div>
    </div>
  );
}
