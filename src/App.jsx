import { Navigate, Route, Routes } from "react-router-dom";
import LandingPage from "./components/LandingPage/LandingPage";
import StaffLogin from "./components/auth/StaffLogin";
import AdminLogin from "./components/auth/AdminLogin";
import SetPassword from "./components/auth/SetPassword";
import RequireAdmin from "./components/auth/RequireAdmin";
import RequireStaff from "./components/auth/RequireStaff";
import StaffDashboard from "./components/staff-dashboard/StaffDashboard";
import AdminDashboard from "./components/admin-dashboard/AdminDashboard";

function App() {
  return (
    <Routes>
      {/* Public */}
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<StaffLogin />} />
      <Route path="/admin/login" element={<AdminLogin />} />
      <Route path="/set-password" element={<SetPassword />} />

      {/* Staff only */}
      <Route element={<RequireStaff />}>
        <Route path="/dashboard" element={<StaffDashboard />} />
      </Route>

      {/* Admin only: everything under /admin except /admin/login */}
      <Route element={<RequireAdmin />}>
        <Route path="/admin/*" element={<AdminDashboard />} />
      </Route>

      {/* Unknown URL: back to the landing page */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;