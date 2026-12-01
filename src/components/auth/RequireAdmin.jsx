import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../Context/AuthContext.jsx";

// Wrap admin routes with this. Non-admins are sent back to the login page.
export default function RequireAdmin() {
  const { loading, session, isAdmin } = useAuth();
  const location = useLocation();

  if (loading) return <p role="status" style={{ padding: "2rem" }}>Checking access…</p>;
  if (!session || !isAdmin) {
    return <Navigate to="/admin/login" replace state={{ from: location }} />;
  }
  return <Outlet />;
}