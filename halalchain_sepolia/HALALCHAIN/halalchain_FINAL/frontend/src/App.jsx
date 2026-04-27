import { Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";

import Login              from "./pages/Login";
import Register           from "./pages/Register";
import AdminDashboard     from "./pages/AdminDashboard";
import AdminReports       from "./pages/AdminReports";
import SubmitterDashboard from "./pages/SubmitterDashboard";
import ProductDetail      from "./pages/ProductDetail";
import ProductList        from "./pages/ProductList";
import CertificatePage    from "./pages/CertificatePage";
import PublicVerify       from "./pages/PublicVerify";
import Home               from "./pages/Home";
import ResubmitPage       from "./pages/ResubmitPage";
import RenewPage          from "./pages/RenewPage";
import Contact            from "./pages/Contact";

function DashboardRedirect() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return user.role === "admin"
    ? <Navigate to="/admin"     replace />
    : <Navigate to="/submitter" replace />;
}

function Private({ children, roles }) {
  const { user, loading } = useAuth();
  if (loading) return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="w-8 h-8 border-[3px] border-green-700 border-t-transparent rounded-full animate-spin" />
    </div>
  );
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login"    element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/"                    element={<Home />} />
        <Route path="/contact"             element={<Contact />} />
        <Route path="/verify"              element={<PublicVerify />} />
        <Route path="/verify/:productCode" element={<PublicVerify />} />

        <Route path="/dashboard" element={<Private><DashboardRedirect /></Private>} />

        <Route path="/admin" element={
          <Private roles={["admin"]}><AdminDashboard /></Private>
        } />
        <Route path="/reports" element={
          <Private roles={["admin"]}><AdminReports /></Private>
        } />

        <Route path="/submitter" element={
          <Private roles={["admin", "user"]}><SubmitterDashboard /></Private>
        } />

        <Route path="/products" element={<ProductList />} />

        <Route path="/products/:id/resubmit" element={
          <Private><ResubmitPage /></Private>
        } />
        <Route path="/products/:id/renew" element={
          <Private><RenewPage /></Private>
        } />
        <Route path="/products/:id" element={
          <Private><ProductDetail /></Private>
        } />
        <Route path="/certificates/:productCode" element={
          <Private><CertificatePage /></Private>
        } />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}
