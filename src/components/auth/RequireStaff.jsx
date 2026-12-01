import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../Context/AuthContext.jsx";

// Wrap staff pages with this. Signed-out visitors go to /login, admins go to the admin portal,
// and deactivated or non-staff accounts are sent back to /login.
export default function RequireStaff() {
  const { loading, session, profile } = useAuth();
  const location = useLocation();

  if (loading) return <p role="status" style={{ padding: "2rem" }}>Checking access…</p>;

  if (!session) return <Navigate to="/login" replace state={{ from: location }} />;
  if (profile?.role === "admin") return <Navigate to="/admin/dashboard" replace />;

  const isActiveStaff = profile?.role === "teacher" && profile.status !== "inactive";
  if (!isActiveStaff) return <Navigate to="/login" replace />;

  return <Outlet />;
}