import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { authAPI } from "../utils/api";

const ADMIN_LINKS = [
  { to: "/admin", label: "Products", match: (pathname) => pathname === "/admin" },
  { to: "/reports", label: "Reports", match: (pathname) => pathname === "/reports" },
  { to: "/products", label: "Browse", match: (pathname) => pathname === "/products" },
  { to: "/verify", label: "Verify", match: (pathname) => pathname.startsWith("/verify") },
];

const USER_LINKS = [
  { to: "/submitter", label: "My Products", match: (pathname) => pathname === "/submitter" },
  { to: "/products", label: "Browse", match: (pathname) => pathname === "/products" },
  { to: "/verify", label: "Verify", match: (pathname) => pathname.startsWith("/verify") },
  { to: "/contact", label: "Contact", match: (pathname) => pathname === "/contact" },
];

const GUEST_LINKS = [
  { to: "/products", label: "Browse", match: (pathname) => pathname === "/products" },
  { to: "/verify", label: "Verify", match: (pathname) => pathname.startsWith("/verify") },
  { to: "/contact", label: "Contact", match: (pathname) => pathname === "/contact" },
];

function NavLink({ link, pathname, onClick }) {
  const active = link.match(pathname);

  return (
    <Link
      to={link.to}
      onClick={onClick}
      className={`px-3.5 py-1.5 rounded-lg text-sm font-medium transition-colors ${
        active
          ? "bg-green-50 text-green-800"
          : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
      }`}
    >
      {link.label}
    </Link>
  );
}

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  const handleLogout = async () => {
    try {
      await authAPI.logout();
    } catch {}
    logout();
    navigate("/login");
  };

  const isAdmin = user?.role === "admin";
  const navLinks = user ? (isAdmin ? ADMIN_LINKS : USER_LINKS) : GUEST_LINKS;
  const brandTarget = user ? (isAdmin ? "/admin" : "/submitter") : "/";

  return (
    <nav className="bg-white border-b border-gray-100 sticky top-0 z-40 shadow-sm">
      <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
        <Link to={brandTarget} className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-green-900 flex items-center justify-center flex-shrink-0">
            <span className="text-yellow-400 font-bold text-xs">HC</span>
          </div>
          <span className="font-bold text-gray-900 text-sm">HalalChain</span>
        </Link>

        <div className="hidden md:flex items-center gap-1">
          {navLinks.map((link) => (
            <NavLink key={link.to} link={link} pathname={location.pathname} />
          ))}
        </div>

        {user ? (
          <div className="relative">
            <button
              onClick={() => setOpen((value) => !value)}
              className="flex items-center gap-2 px-3 py-1.5 rounded-xl hover:bg-gray-50 transition-colors"
            >
              <div className="w-7 h-7 rounded-lg bg-green-900 flex items-center justify-center">
                <span className="text-white text-xs font-bold">
                  {user.name?.[0]?.toUpperCase() || "U"}
                </span>
              </div>
              <span className="text-sm text-gray-700 font-medium hidden sm:block max-w-32 truncate">
                {user.name}
              </span>
              <svg
                className={`w-4 h-4 text-gray-400 transition-transform ${open ? "rotate-180" : ""}`}
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>

            {open && (
              <div className="absolute right-0 top-full mt-1.5 w-56 bg-white rounded-xl shadow-lg border border-gray-100 py-1.5 z-50">
                <div className="px-4 py-2.5 border-b border-gray-100">
                  <p className="text-sm font-semibold text-gray-900 truncate">{user.name}</p>
                  <p className="text-xs text-gray-400 truncate">{user.email}</p>
                  <span
                    className={`inline-block mt-1 px-2 py-0.5 rounded-full text-xs font-medium ${
                      isAdmin ? "bg-purple-100 text-purple-700" : "bg-green-100 text-green-700"
                    }`}
                  >
                    {isAdmin ? "Admin" : "Submitter"}
                  </span>
                </div>

                {navLinks.map((link) => (
                  <Link
                    key={link.to}
                    to={link.to}
                    className="block md:hidden px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                  >
                    {link.label}
                  </Link>
                ))}

                <button
                  onClick={handleLogout}
                  className="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50 transition-colors"
                >
                  Sign out
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <Link
              to="/login"
              className="px-3.5 py-1.5 text-sm text-gray-700 font-medium rounded-lg hover:bg-gray-50 transition-colors"
            >
              Sign In
            </Link>
            <Link
              to="/register"
              className="px-4 py-1.5 bg-green-900 text-white text-sm font-semibold rounded-lg hover:bg-green-800 transition-colors"
            >
              Register
            </Link>
          </div>
        )}
      </div>
    </nav>
  );
}
