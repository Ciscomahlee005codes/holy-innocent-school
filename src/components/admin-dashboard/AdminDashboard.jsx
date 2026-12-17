import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../Context/AuthContext.jsx";
import { TERM_LABELS, shortSession, useSchoolSettings } from "../../hooks/useSchoolSettings.js";
import SchoolLogo from "../SchoolLogo.jsx";
import { SCHOOL_NAME } from "../../lib/school.js";
import AcademicsPage from "./pages/AcademicsPage";
import AnnouncementsPage from "./pages/AnnouncementsPage";
import DashboardPage from "./pages/DashboardPage";
import ResultsPage from "./pages/ResultsPage";
import StaffPage from "./pages/StaffPage";
import StudentsPage from "./pages/StudentsPage";
import AdminProfilePage from "./pages/AdminProfilePage";
import PromotionPolicyPage from "./pages/PromotionPolicyPage";
import ReportRemarksPage from "./pages/ReportRemarksPage.jsx";
import ResultHistoryPage from "../staff-dashboard/staff-pages/ResultHistoryPage.jsx";
import "./AdminDashboard.css";

const NAV_GROUPS = [
  {
    label: "OVERVIEW",
    items: [{ id: "dashboard", label: "Dashboard", icon: "⌂" }],
  },
  {
    label: "SCHOOL MANAGEMENT",
    items: [
      { id: "students", label: "Students", icon: "♧" },
      { id: "staff", label: "Staff", icon: "♙" },
      { id: "academics", label: "Classes & subjects", icon: "▦" },
      { id: "results", label: "Results", icon: "▤" },
      { id: "result-history", label: "Result history", icon: "◷" },
      { id: "reports-remarks", label: "Report remarks", icon: "✎" },
      { id: "promotion-policy", label: "Promotion policy", icon: "✓" },
      { id: "announcements", label: "Events & announcements", icon: "▣" },
    ],
  },
  {
    label: "ACCOUNT",
    items: [{ id: "profile", label: "Profile", icon: "◉" }],
  },
];

const PAGES = {
  dashboard: <DashboardPage />,
  students: <StudentsPage />,
  staff: <StaffPage />,
  academics: <AcademicsPage />,
  results: <ResultsPage />,
  "result-history": (
    <div className="admin-result-history">
      <ResultHistoryPage isAdmin />
    </div>
  ),
  "reports-remarks": <ReportRemarksPage />,
  "promotion-policy": <PromotionPolicyPage />,
  announcements: <AnnouncementsPage />,
  profile: <AdminProfilePage />,
};

const SECTION_ITEMS = NAV_GROUPS.flatMap((group) => group.items);

export default function AdminDashboard() {
  const [navOpen, setNavOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const { signOut, profile, user } = useAuth();
  const settings = useSchoolSettings();
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const routeSection = pathname.replace(/\/+$/, "").split("/").pop();
  const activeSection = SECTION_ITEMS.some((item) => item.id === routeSection) ? routeSection : "dashboard";
  const activeLabel = SECTION_ITEMS.find((item) => item.id === activeSection).label;
  const adminName = profile?.full_name || user?.user_metadata?.full_name || "Administrator";
  const adminInitial = (adminName.trim()[0] || user?.email?.[0] || "A").toUpperCase();

  useEffect(() => {
    if (!logoutConfirmOpen) return undefined;
    function handleKeyDown(event) {
      if (event.key === "Escape" && !loggingOut) setLogoutConfirmOpen(false);
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [logoutConfirmOpen, loggingOut]);

  function closeNavigation() {
    setNavOpen(false);
  }

  async function handleLogout() {
    setLogoutError("");
    setLoggingOut(true);
    try {
      const { error } = await signOut();
      if (error) {
        setLogoutError("Could not log out. Please try again.");
        return;
      }
      navigate("/admin/login", { replace: true });
    } catch {
      setLogoutError("Could not log out. Please try again.");
    } finally {
      setLoggingOut(false);
    }
  }

  return (
    <div className="admin-app" id="dashboard">
      {navOpen && (
        <button
          aria-label="Close admin navigation"
          className="admin-mobile-overlay"
          onClick={() => setNavOpen(false)}
          type="button"
        />
      )}
      <aside className={navOpen ? "admin-sidebar admin-sidebar-open" : "admin-sidebar"} id="admin-sidebar">
        <a className="admin-brand" href="/">
          <SchoolLogo className="admin-brand-logo" />
          <span>{SCHOOL_NAME}<small>ADMIN PORTAL</small></span>
        </a>
        <div className="admin-school-label">{SCHOOL_NAME.toUpperCase()}</div>
        <nav aria-label="Admin dashboard navigation" className="admin-nav">
          {NAV_GROUPS.map((group) => (
            <section className="admin-nav-group" key={group.label}>
              <h2>{group.label}</h2>
              {group.items.map((item) => (
                <Link
                  aria-current={activeSection === item.id ? "page" : undefined}
                  className={activeSection === item.id ? "admin-nav-item admin-nav-active" : "admin-nav-item"}
                  key={item.id}
                  onClick={closeNavigation}
                  to={`/admin/${item.id}`}
                >
                  <span aria-hidden="true">{item.icon}</span>{item.label}
                </Link>
              ))}
            </section>
          ))}
        </nav>
        <div className="admin-sidebar-bottom">
          {logoutError && <p className="admin-sidebar-error" role="alert">{logoutError}</p>}
          <div className="admin-sidebar-note">
            <span>School year</span>
            <strong>{settings ? settings.session.replace("/", " / ") : "—"}</strong>
          </div>
          <button
            className="admin-logout"
            onClick={() => {
              setLogoutError("");
              setLogoutConfirmOpen(true);
            }}
            type="button"
          >
            <span aria-hidden="true">↪</span>Log out
          </button>
        </div>
      </aside>

      {logoutConfirmOpen && (
        <div
          className="admin-logout-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !loggingOut) setLogoutConfirmOpen(false);
          }}
        >
          <section
            aria-labelledby="admin-logout-title"
            aria-modal="true"
            className="admin-logout-dialog"
            role="dialog"
          >
            <span aria-hidden="true" className="admin-logout-dialog-icon">↪</span>
            <h2 id="admin-logout-title">Log out of the admin portal?</h2>
            <p>You will need to sign in again to continue managing the school.</p>
            {logoutError && <p className="admin-logout-dialog-error" role="alert">{logoutError}</p>}
            <div className="admin-logout-dialog-actions">
              <button
                autoFocus
                className="admin-logout-cancel"
                disabled={loggingOut}
                onClick={() => setLogoutConfirmOpen(false)}
                type="button"
              >
                Cancel
              </button>
              <button
                className="admin-logout-confirm"
                disabled={loggingOut}
                onClick={handleLogout}
                type="button"
              >
                {loggingOut ? "Logging out…" : "Yes, log out"}
              </button>
            </div>
          </section>
        </div>
      )}

      <main className="admin-main">
        <header className="admin-topbar">
          <button
            aria-controls="admin-sidebar"
            aria-expanded={navOpen}
            aria-label={navOpen ? "Close navigation" : "Open navigation"}
            className="admin-menu-button"
            onClick={() => setNavOpen((open) => !open)}
            type="button"
          >{navOpen ? "×" : "☰"}</button>
          <div className="admin-breadcrumb">Admin portal <span>/</span> <strong>{activeLabel}</strong></div>
          <div className="admin-topbar-right">
            {settings && (
              <span className="admin-term-badge">
                {TERM_LABELS[settings.term].toUpperCase()} · {shortSession(settings.session)}
              </span>
            )}
            <Link aria-label="View admin profile" className="admin-user-link" to="/admin/profile">
              <span className="admin-user-avatar">{adminInitial}</span>
              <span className="admin-user-name">{adminName}<small>School admin</small></span>
            </Link>
          </div>
        </header>

        <div className="admin-content">
          {PAGES[activeSection]}
          <footer className="admin-footer">{SCHOOL_NAME} · Live Supabase data</footer>
        </div>
      </main>
    </div>
  );
}