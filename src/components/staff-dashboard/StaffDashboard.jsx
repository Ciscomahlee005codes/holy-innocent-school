import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../Context/AuthContext.jsx";
import "./StaffDashboard.css";
import DashboardPage from "./staff-pages/DashboardPage";
import StudentsPage from "./staff-pages/StudentsPage";
import ClassesSubjectsPage from "./staff-pages/ClassesSubjectsPage";
import EnterResultsPage from "./staff-pages/EnterResultsPage";
import SubmittedResultsPage from "./staff-pages/SubmittedResultsPage";
import ResultHistoryPage from "./staff-pages/ResultHistoryPage";
import ProfilePage from "./staff-pages/ProfilePage";
import SettingsPage from "./staff-pages/SettingsPage";
import { getGrade, getScore, getTotal } from "./staff-pages/results";

/* ------------------------------------------------------------------ */
/* DEMO DATA                                                           */
/* In production: STAFF + ASSIGNMENTS come from your auth/API after    */
/* login. The admin assigns them; the teacher can never edit them.     */
/* ------------------------------------------------------------------ */
// One row = "this teacher teaches THIS subject in THIS class"
const ASSIGNMENTS = [
  { className: "JSS 1", subject: "Mathematics" },
  { className: "JSS 2", subject: "Mathematics" },
  { className: "JSS 2", subject: "Basic Science" },
  { className: "SSS 1", subject: "Mathematics" },
];

// Whole-school roster (the portal only ever shows the teacher's slice of it)
const SCHOOL_STUDENTS = [
  { id: 1, name: "Adaeze Okafor", admission: "HIS/24/018", className: "JSS 2", email: "guardian.adaeze@example.com", guardianPhone: "+234 803 000 1018" },
  { id: 2, name: "Chinedu Eze", admission: "HIS/24/021", className: "JSS 2", email: "guardian.chinedu@example.com", guardianPhone: "+234 803 000 1021" },
  { id: 3, name: "Nneka Mbah", admission: "HIS/24/026", className: "JSS 2", email: "guardian.nneka@example.com", guardianPhone: "+234 803 000 1026" },
  { id: 4, name: "Emeka Nwosu", admission: "HIS/24/033", className: "JSS 1", email: "guardian.emeka@example.com", guardianPhone: "+234 803 000 1033" },
  { id: 5, name: "Ngozi Obi", admission: "HIS/24/041", className: "SSS 1", email: "guardian.ngozi@example.com", guardianPhone: "+234 803 000 1041" },
  { id: 6, name: "Tobenna Agu", admission: "HIS/24/052", className: "JSS 3", email: "guardian.tobenna@example.com", guardianPhone: "+234 803 000 1052" }, // not in this teacher's classes
];

const INITIAL_SCORES = {
  1: { Mathematics: { ca: 36, exam: 59 }, "Basic Science": { ca: 34, exam: 51 } },
  2: { Mathematics: { ca: 31, exam: 48 }, "Basic Science": { ca: 35, exam: 54 } },
  3: { Mathematics: { ca: 33, exam: 57 }, "Basic Science": { ca: 37, exam: 58 } },
  4: { Mathematics: { ca: 32, exam: 49 } },
  5: { Mathematics: { ca: 34, exam: 58 } },
  6: {},
};

const NAV_GROUPS = [
  {
    label: "MAIN MENU",
    items: [
      { id: "dashboard", label: "Dashboard", icon: "dashboard" },
      { id: "students", label: "My Students", icon: "students" },
      { id: "classes-subjects", label: "My Classes & Subjects", icon: "classes" },
    ],
  },
  {
    label: "ACADEMIC MANAGEMENT",
    items: [
      { id: "enter-results", label: "Enter Results", icon: "edit" },
      { id: "submitted-results", label: "Submitted Results", icon: "submitted" },
      { id: "result-history", label: "Result History", icon: "history" },
    ],
  },
  {
    label: "ACCOUNT",
    items: [
      { id: "profile", label: "My Profile", icon: "profile" },
      { id: "settings", label: "Settings", icon: "settings" },
    ],
  },
];

const PAGE_TITLES = {
  dashboard: "Dashboard",
  students: "My Students",
  "classes-subjects": "My Classes & Subjects",
  "enter-results": "Enter Results",
  "submitted-results": "Submitted Results",
  "result-history": "Result History",
  profile: "My Profile",
  settings: "Settings",
};

const unique = (list) => [...new Set(list)];
const key = (className, subject) => `${className}|${subject}`;

const NAV_ICONS = {
  dashboard: <><rect x="3.5" y="3.5" width="7" height="7" rx="1" /><rect x="13.5" y="3.5" width="7" height="7" rx="1" /><rect x="3.5" y="13.5" width="7" height="7" rx="1" /><rect x="13.5" y="13.5" width="7" height="7" rx="1" /></>,
  students: <><circle cx="9" cy="8" r="3.25" /><path d="M3.5 20v-1.6a5.5 5.5 0 0 1 11 0V20zM16 5.2a3.2 3.2 0 0 1 0 6.1m1.3 2.2a4.6 4.6 0 0 1 3.2 4.4V20h-3.1" /></>,
  classes: <><path d="M3.5 5.5A2.5 2.5 0 0 1 6 3h12a2.5 2.5 0 0 1 2.5 2.5v13A2.5 2.5 0 0 0 18 16H6a2.5 2.5 0 0 0-2.5 2.5z" /><path d="M3.5 18.5A2.5 2.5 0 0 1 6 16h12M8 7h8M8 10.5h8" /></>,
  edit: <><path d="M12 20h9" /><path d="m16.5 3.5 4 4L9 19l-5 1 1-5z" /><path d="m14.5 5.5 4 4" /></>,
  submitted: <><path d="M7 3.5h7l4 4V12M7 3.5A2.5 2.5 0 0 0 4.5 6v12A2.5 2.5 0 0 0 7 20.5h5" /><path d="M14 3.8V8h4M8 11h6M8 14.5h3" /><circle cx="17.5" cy="17.5" r="3.5" /><path d="m16 17.5 1 1 2-2" /></>,
  history: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3.5 2M4 5.5v4h4" /><path d="M4.6 9A8.5 8.5 0 0 1 19 6" /></>,
  profile: <><circle cx="12" cy="8" r="3.5" /><path d="M4.5 20a7.5 7.5 0 0 1 15 0z" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.3 1-1.4 2.4-1.6-.6a7.7 7.7 0 0 1-1.6.9l-.3 1.7h-2.8l-.3-1.7a7.7 7.7 0 0 1-1.6-.9l-1.6.6-1.4-2.4 1.3-1a7 7 0 0 1 0-1.9l-1.3-1 1.4-2.4 1.6.6a7.7 7.7 0 0 1 1.6-.9l.3-1.7h2.8l.3 1.7a7.7 7.7 0 0 1 1.6.9l1.6-.6 1.4 2.4-1.3 1a7 7 0 0 1-.1 1.8z" transform="translate(-1 -1) scale(1.08)" /></>,
  logout: <><path d="M10 4H5.5A1.5 1.5 0 0 0 4 5.5v13A1.5 1.5 0 0 0 5.5 20H10" /><path d="m14 8 4 4-4 4M8 12h10" /></>,
};

function NavIcon({ name }) {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      height="19"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.7"
      viewBox="0 0 24 24"
      width="19"
    >
      {NAV_ICONS[name] ?? NAV_ICONS.dashboard}
    </svg>
  );
}

function getInitials(name) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "?";
}

function Crest() {
  return (
    <svg viewBox="0 0 48 48" width="38" height="38" aria-hidden="true">
      <path d="M24 3 42 10v13c0 11-7.3 18.7-18 22C13.3 41.7 6 34 6 23V10z" fill="#c59a4a" />
      <path d="M24 12v23M15 20h18" stroke="#173c30" strokeWidth="3" strokeLinecap="round" />
      <path d="m18 31 6 4 6-4" fill="none" stroke="#173c30" strokeWidth="2" />
    </svg>
  );
}

export default function StaffDashboard() {
  const [page, setPage] = useState("dashboard");
  const [navOpen, setNavOpen] = useState(false);
  const [showLogoutConfirmation, setShowLogoutConfirmation] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [schoolStudents, setSchoolStudents] = useState(SCHOOL_STUDENTS);
  const [scores, setScores] = useState(INITIAL_SCORES);
  const [submissions, setSubmissions] = useState({}); // { "JSS 2|Mathematics": "2026-11-24" }
  const [notice, setNotice] = useState("");
  const { signOut, profile, user } = useAuth();
  const routerNavigate = useNavigate();
  const staffName =
    profile?.full_name || user?.user_metadata?.full_name || user?.email || "Staff member";
  const staffInitials = getInitials(staffName);
  const staffRole = profile?.role === "teacher" ? "Teacher" : profile?.role || "Staff";
  const staffDetails = [staffRole, profile?.staff_number].filter(Boolean).join(" · ");

  /* ---------- what this teacher is allowed to see ---------- */
  const assignments = ASSIGNMENTS;
  const classes = useMemo(() => unique(assignments.map((a) => a.className)), [assignments]);
  const subjects = useMemo(() => unique(assignments.map((a) => a.subject)), [assignments]);

  const subjectsForClass = (className) =>
    assignments.filter((a) => a.className === className).map((a) => a.subject);
  const canTeach = (className, subject) =>
    assignments.some((a) => a.className === className && a.subject === subject);

  const [selectedClass, setSelectedClassRaw] = useState(assignments[0].className);
  const [selectedSubject, setSelectedSubjectRaw] = useState(assignments[0].subject);

  // Changing class auto-corrects the subject so you never land on a pair you don't teach
  function setSelectedClass(className) {
    if (!classes.includes(className)) return;
    setSelectedClassRaw(className);
    const allowed = subjectsForClass(className);
    if (!allowed.includes(selectedSubject)) setSelectedSubjectRaw(allowed[0]);
  }
  function setSelectedSubject(subject) {
    if (!subjects.includes(subject)) return;
    setSelectedSubjectRaw(subject);
    if (!canTeach(selectedClass, subject)) {
      setSelectedClassRaw(assignments.find((a) => a.subject === subject).className);
    }
  }

  // Only students in the teacher's classes are exposed to the pages
  const students = useMemo(
    () => schoolStudents.filter((s) => classes.includes(s.className)),
    [schoolStudents, classes],
  );
  const classStudents = students.filter((s) => s.className === selectedClass);

  const [selectedStudentId, setSelectedStudentId] = useState(
    () => SCHOOL_STUDENTS.find((s) => s.className === assignments[0].className)?.id,
  );
  const selectedStudent =
    students.find((s) => s.id === selectedStudentId) ?? classStudents[0] ?? students[0];

  const locked = Boolean(submissions[key(selectedClass, selectedSubject)]);

  // Average across ONLY the class+subject pairs this teacher teaches
  const classAverage = useMemo(() => {
    const totals = assignments.flatMap(({ className, subject }) =>
      students.filter((s) => s.className === className).map((s) => getTotal(scores, s.id, subject)),
    );
    if (!totals.length) return 0;
    return Math.round(totals.reduce((sum, t) => sum + t, 0) / totals.length);
  }, [scores, students, assignments]);

  /* ---------- actions ---------- */
  function navigate(nextPage) {
    setPage(nextPage);
    setNotice("");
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
      routerNavigate("/login", { replace: true });
    } catch {
      setLogoutError("Could not log out. Please try again.");
    } finally {
      setLoggingOut(false);
    }
  }

  function updateScore(studentId, field, value) {
    if (!canTeach(selectedClass, selectedSubject)) {
      setNotice("You are not assigned to this class and subject.");
      return;
    }
    if (locked) {
      setNotice(`${selectedSubject} (${selectedClass}) was already submitted. Ask the admin to reopen it.`);
      return;
    }
    const max = field === "ca" ? 40 : 60;
    const nextValue = value === "" ? "" : Math.min(max, Math.max(0, Number(value)));
    setScores((current) => ({
      ...current,
      [studentId]: {
        ...current[studentId],
        [selectedSubject]: {
          ...getScore(current, studentId, selectedSubject),
          [field]: nextValue,
        },
      },
    }));
    setNotice("Draft saved. Totals update automatically.");
  }

  function submitResults() {
    if (locked) return;
    const missing = classStudents.filter((s) => {
      const sc = getScore(scores, s.id, selectedSubject);
      return sc.ca === "" || sc.exam === "" || sc.ca == null || sc.exam == null;
    });
    if (missing.length) {
      setNotice(`Complete scores for ${missing.map((s) => s.name).join(", ")} before submitting.`);
      return false;
    }
    setSubmissions((current) => ({ ...current, [key(selectedClass, selectedSubject)]: new Date().toISOString().slice(0, 10) }));
    setNotice(`${selectedSubject} results for ${selectedClass} were submitted.`);
    return true;
  }

  function addStudent(nameValue, className) {
    const name = nameValue.trim();
    if (!name) return false;
    if (!classes.includes(className)) {
      setNotice("You can only add students to classes you teach.");
      return false;
    }
    const id = Math.max(0, ...schoolStudents.map((s) => s.id)) + 1;
    const student = {
      id,
      name,
      admission: `HIS/26/${String(id).padStart(3, "0")}`,
      className,
      email: `guardian.student${id}@example.com`,
      guardianPhone: `+234 803 000 ${String(1000 + id)}`,
    };
    setSchoolStudents((current) => [...current, student]);
    setScores((current) => ({ ...current, [id]: {} }));
    setNotice(`${name} was added to ${className}.`);
    return true;
  }

  // Classes and subjects are assigned by the school admin, not the teacher
  function addAcademicRecord() {
    setNotice("Classes and subjects are assigned by the school admin. Contact the admin to change yours.");
    return false;
  }

  function openShare(method) {
    if (!selectedStudent) return;
    const lines = subjectsForClass(selectedStudent.className).map((subject) => {
      const total = getTotal(scores, selectedStudent.id, subject);
      return `${subject}: ${total}/100 (${getGrade(total)})`;
    });
    const message = `Result for ${selectedStudent.name} (${selectedStudent.className})\n${lines.join("\n")}\n\nHoly Innocents Secondary School`;
    const url =
      method === "email"
        ? `mailto:${selectedStudent.email}?subject=${encodeURIComponent("Student result")}&body=${encodeURIComponent(message)}`
        : `https://wa.me/?text=${encodeURIComponent(message)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  /* ---------- props shared with every page ---------- */
  const pageProps = {
    // existing contract (now scoped to this teacher)
    classes,
    subjects,
    students,
    scores,
    selectedClass,
    setSelectedClass,
    selectedSubject,
    setSelectedSubject,
    selectedStudent,
    selectedStudentId,
    setSelectedStudentId,
    classStudents,
    classAverage,
    notice,
    setNotice,
    setPage: navigate,
    updateScore,
    addStudent,
    addAcademicRecord,
    openShare,
    // new
    assignments,
    availableSubjects: subjectsForClass(selectedClass),
    subjectsForClass,
    canTeach,
    submissions,
    locked,
    submitResults,
  };

  const pages = {
    dashboard: <DashboardPage {...pageProps} />,
    students: <StudentsPage {...pageProps} />,
    "classes-subjects": <ClassesSubjectsPage {...pageProps} />,
    "enter-results": <EnterResultsPage {...pageProps} />,
    "submitted-results": <SubmittedResultsPage {...pageProps} />,
    "result-history": <ResultHistoryPage {...pageProps} />,
    profile: <ProfilePage />,
    settings: <SettingsPage />,
  };

  return (
    <div className="sd-app">
      {navOpen && (
        <button className="sd-mobile-overlay" type="button" aria-label="Close navigation menu" onClick={() => setNavOpen(false)} />
      )}
      <aside className={navOpen ? "sd-sidebar sd-mobile-open" : "sd-sidebar"} id="sd-sidebar">
        <a className="sd-brand" href="/"><Crest /><span>Holy Innocents<small>SCHOOL PORTAL</small></span></a>
        <nav className="sd-nav" aria-label="Staff dashboard">
          {NAV_GROUPS.map((group) => (
            <section className="sd-nav-group" key={group.label}>
              <h2 className="sd-nav-label">{group.label}</h2>
              {group.items.map((item) => (
                <button
                  aria-current={page === item.id ? "page" : undefined}
                  className={page === item.id ? "sd-nav-item sd-active" : "sd-nav-item"}
                  key={item.id}
                  onClick={() => navigate(item.id)}
                  type="button"
                >
                  <span className="sd-nav-icon"><NavIcon name={item.icon} /></span>{item.label}
                </button>
              ))}
            </section>
          ))}
          <section className="sd-nav-group sd-account-group">
            <h2 className="sd-nav-label">SESSION</h2>
            <button
              aria-haspopup="dialog"
              className="sd-nav-item"
              onClick={() => {
                setNavOpen(false);
                setLogoutError("");
                setShowLogoutConfirmation(true);
              }}
              type="button"
            >
              <span className="sd-nav-icon"><NavIcon name="logout" /></span>Logout
            </button>
          </section>
        </nav>
        <div className="sd-sidebar-bottom">
          <a className="sd-school-link" href="/">← School website</a>
        </div>
      </aside>
      <main className="sd-main">
        <header className="sd-topbar">
          <button
            className="sd-mobile-menu"
            type="button"
            aria-controls="sd-sidebar"
            aria-expanded={navOpen}
            aria-label={navOpen ? "Close navigation menu" : "Open navigation menu"}
            onClick={() => setNavOpen((open) => !open)}
          >
            <span className="sd-menu-icon" aria-hidden="true">{navOpen ? "×" : "☰"}</span>
          </button>
          <div className="sd-mobile-brand"><Crest /><span>Holy Innocents<small>School Portal</small></span></div>
          <div className="sd-breadcrumb">School Portal <span>/</span> <strong>{PAGE_TITLES[page]}</strong></div>
          <button
            aria-label="View my profile"
            className="sd-user sd-user-button"
            onClick={() => navigate("profile")}
            type="button"
          >
            <span className="sd-user-avatar">{staffInitials}</span>
            <span className="sd-user-info">{staffName}<small>{staffDetails}</small></span>
          </button>
        </header>
        <div className="sd-page-content">
          <div className="sd-page-title">
            <div><span className="sd-kicker">HOLY INNOCENTS SECONDARY SCHOOL</span><h1>{PAGE_TITLES[page]}</h1></div>
          </div>

          {notice && <p className="sd-toast" role="status">{notice}<button aria-label="Dismiss notification" onClick={() => setNotice("")}>×</button></p>}
          {pages[page]}
          <footer className="sd-footer">Interface preview · Sample records only · Not connected to a live student database</footer>
        </div>
      </main>
      {showLogoutConfirmation && (
        <div
          className="sd-modal-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !loggingOut) setShowLogoutConfirmation(false);
          }}
        >
          <section
            aria-describedby="sd-logout-description"
            aria-labelledby="sd-logout-title"
            aria-modal="true"
            className="sd-confirm-modal"
            onKeyDown={(event) => {
              if (event.key === "Escape" && !loggingOut) setShowLogoutConfirmation(false);
            }}
            role="dialog"
            tabIndex={-1}
          >
            <span className="sd-modal-icon" aria-hidden="true">↪</span>
            <h2 id="sd-logout-title">Log out of the staff portal?</h2>
            <p id="sd-logout-description">You’ll be returned to the staff sign-in page.</p>
            <div className="sd-modal-actions">
              <button
                autoFocus
                className="sd-secondary-btn"
                disabled={loggingOut}
                onClick={() => setShowLogoutConfirmation(false)}
                type="button"
              >Cancel</button>
              <button
                className="sd-primary-btn"
                disabled={loggingOut}
                onClick={handleLogout}
                type="button"
              >{loggingOut ? "Logging out…" : "Yes, log out"}</button>
            </div>
            {logoutError && <p className="sd-sheet-message sd-sheet-message-error" role="alert">{logoutError}</p>}
          </section>
        </div>
      )}
    </div>
  );
}