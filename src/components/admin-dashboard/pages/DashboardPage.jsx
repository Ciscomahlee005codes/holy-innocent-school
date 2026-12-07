import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import SchoolLogo from "../../SchoolLogo.jsx";
import { supabase } from "../../../lib/supabase.js";
import { getStudentPhotoUrls } from "../../../lib/studentPhotos.js";
import { useAuth } from "../../../Context/AuthContext.jsx";
import { TERM_LABELS, useSchoolSettings } from "../../../hooks/useSchoolSettings.js";
import { SCHOOL_NAME } from "../../../lib/school.js";

const STATUS_LABELS = { active: "Active", on_leave: "On leave", inactive: "Inactive", invited: "Invited" };
const STATUS_CLASS = {
  active: "admin-present",
  on_leave: "admin-away",
  inactive: "admin-inactive",
  invited: "admin-pending",
};

const dateFormat = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short", year: "numeric" });

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function getInitials(name, email) {
  const parts = (name || email || "?").trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "?";
}

function monthLabel(monthStart) {
  return new Date(`${monthStart}T00:00:00`).toLocaleDateString("en-NG", { month: "short" });
}

export default function DashboardPage() {
  const { profile } = useAuth();
  const settings = useSchoolSettings();
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [studentPhotoUrls, setStudentPhotoUrls] = useState({});

  const loadOverview = useCallback(async () => {
    setLoading(true);

    const results = await Promise.all([
      supabase.from("students").select("id", { count: "exact", head: true }).eq("status", "active"),
      supabase
        .from("profiles")
        .select("id, full_name, email, subject, status, created_at")
        .eq("role", "teacher")
        .order("created_at", { ascending: false })
        .limit(200),
      supabase.from("class_overview").select("id, name, student_count, subject_count").order("sort_order"),
      supabase.from("subjects").select("id", { count: "exact", head: true }),
      supabase.from("results").select("id", { count: "exact", head: true }).eq("status", "pending"),
      supabase
        .from("students")
        .select("id, full_name, registration_number, photo_path, created_at, classes(name)")
        .order("created_at", { ascending: false })
        .limit(5),
      supabase.from("enrollment_by_month").select("month_start, enrolled").order("month_start"),
    ]);
    const [studentCount, staff, classes, subjectCount, pendingCount, recent, enrollment] = results;
    if (!recent.error) {
      const urls = await getStudentPhotoUrls((recent.data ?? []).map((student) => student.photo_path));
      setStudentPhotoUrls(urls);
    }

    setOverview({
      students: studentCount.error ? null : studentCount.count ?? 0,
      staff: staff.error ? null : staff.data ?? [],
      classes: classes.error ? null : classes.data ?? [],
      subjects: subjectCount.error ? null : subjectCount.count ?? 0,
      pending: pendingCount.error ? null : pendingCount.count ?? 0,
      recent: recent.error ? null : recent.data ?? [],
      enrollment: enrollment.error ? null : enrollment.data ?? [],
      failed: results.some((result) => result.error),
    });
    setLoading(false);
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const o = overview ?? {};
  const show = (value) => (loading ? "…" : value ?? "—");

  const staffList = o.staff ?? [];
  const invitedCount = staffList.filter((member) => member.status === "invited").length;
  const months = o.enrollment ?? [];
  const maxEnrolled = Math.max(1, ...months.map((month) => month.enrolled));
  const totalEnrolled = months.reduce((sum, month) => sum + month.enrolled, 0);
  const firstName = profile?.full_name?.trim().split(/\s+/)[0] || "Administrator";

  const stats = [
    {
      to: "/admin/students",
      label: "Students",
      value: show(o.students),
      note: "Active students",
      icon: "♧",
    },
    {
      to: "/admin/staff",
      label: "Staff",
      value: show(o.staff ? staffList.length : null),
      note: invitedCount > 0 ? `${invitedCount} yet to accept invite` : "Teaching staff",
      icon: "♙",
    },
    {
      to: "/admin/academics",
      label: "Classes",
      value: show(o.classes ? o.classes.length : null),
      note: `${show(o.subjects)} subjects`,
      icon: "▦",
    },
    {
      to: "/admin/results",
      label: "Results to review",
      value: show(o.pending),
      note: o.pending === 0 ? "All caught up" : "Awaiting your review",
      icon: "▤",
    },
  ];

  return (
    <>
      <section className="admin-welcome">
        <div>
          <p>
            {greeting()}, {firstName}
          </p>
          <h1>School overview</h1>
          <span>
            {settings ? `${TERM_LABELS[settings.term]} · ${settings.session}` : SCHOOL_NAME}
          </span>
        </div>
        <SchoolLogo className="admin-welcome-mark" />
      </section>

      {!loading && o.failed && (
        <p className="admin-announcement-error" role="alert" style={{ marginBottom: "1rem" }}>
          Some figures could not be loaded.{" "}
          <button className="admin-text-link" onClick={loadOverview} type="button">
            Try again
          </button>
        </p>
      )}

      <div className="admin-stat-grid">
        {stats.map((stat) => (
          <Link className="admin-stat-card" key={stat.label} to={stat.to}>
            <span className="admin-stat-label">{stat.label}</span>
            <strong>{stat.value}</strong>
            <small>{stat.note}</small>
            <span aria-hidden="true" className="admin-stat-icon">
              {stat.icon}
            </span>
          </Link>
        ))}
      </div>

      <div className="admin-overview-grid">
        <section aria-labelledby="admin-chart-title" className="admin-panel">
          <div className="admin-panel-heading">
            <div>
              <span className="admin-eyebrow">ENROLMENT</span>
              <h2 id="admin-chart-title">New students, last 12 months</h2>
            </div>
          </div>
          {months.length > 0 ? (
            <>
              <div className="admin-chart">
                {months.map((month) => (
                  <div className="admin-chart-column" key={month.month_start}>
                    <span className="admin-chart-value">{month.enrolled}</span>
                    <div className="admin-chart-track">
                      <span style={{ height: `${(month.enrolled / maxEnrolled) * 100}%` }} />
                    </div>
                    <span className="admin-chart-label">{monthLabel(month.month_start)}</span>
                  </div>
                ))}
              </div>
              <p className="admin-chart-note">
                <span />
                {totalEnrolled} students added in the last 12 months
              </p>
            </>
          ) : (
            <p className="admin-announcement-empty">{loading ? "Loading chart…" : "Chart unavailable right now."}</p>
          )}
        </section>

        <section aria-labelledby="admin-classes-title" className="admin-panel">
          <div className="admin-panel-heading">
            <div>
              <span className="admin-eyebrow">ACADEMIC STRUCTURE</span>
              <h2 id="admin-classes-title">Class summary</h2>
            </div>
            <Link className="admin-text-link" to="/admin/academics">
              Manage →
            </Link>
          </div>
          {loading && <p className="admin-announcement-empty">Loading classes…</p>}
          {!loading && (o.classes ?? []).length === 0 && (
            <p className="admin-announcement-empty">No classes yet.</p>
          )}
          <div className="admin-class-list">
            {(o.classes ?? []).map((item) => (
              <div className="admin-class-row" key={item.id}>
                <span className="admin-class-name">{item.name}</span>
                <span>{item.student_count} students</span>
                <small>{item.subject_count} subjects</small>
              </div>
            ))}
          </div>
        </section>
      </div>

      <div className="admin-lower-grid">
        <section aria-labelledby="admin-recent-title" className="admin-panel admin-table-panel">
          <div className="admin-panel-heading">
            <div>
              <span className="admin-eyebrow">LATEST ENROLMENTS</span>
              <h2 id="admin-recent-title">Recent students</h2>
            </div>
            <Link className="admin-text-link" to="/admin/students">
              All students →
            </Link>
          </div>
          {loading && <p className="admin-announcement-empty">Loading students…</p>}
          {!loading && (o.recent ?? []).length === 0 && (
            <p className="admin-announcement-empty">No students yet. Add the first one on the Students page.</p>
          )}
          {(o.recent ?? []).length > 0 && (
            <div className="admin-table-scroll">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Registration no.</th>
                    <th>Class</th>
                    <th>Added</th>
                  </tr>
                </thead>
                <tbody>
                  {o.recent.map((student) => (
                    <tr key={student.id}>
                      <td>
                        <span className="admin-student-name">
                          {studentPhotoUrls[student.photo_path] ? (
                            <img
                              alt=""
                              className="admin-small-avatar admin-avatar-img"
                              src={studentPhotoUrls[student.photo_path]}
                            />
                          ) : (
                            <span className="admin-small-avatar">{getInitials(student.full_name)}</span>
                          )}
                          {student.full_name}
                        </span>
                      </td>
                      <td>{student.registration_number}</td>
                      <td>
                        {student.classes?.name ? <span className="admin-class-pill">{student.classes.name}</span> : "—"}
                      </td>
                      <td>{dateFormat.format(new Date(student.created_at))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section aria-labelledby="admin-staff-glance-title" className="admin-panel admin-staff-panel">
          <div className="admin-panel-heading">
            <div>
              <span className="admin-eyebrow">STAFF DIRECTORY</span>
              <h2 id="admin-staff-glance-title">Staff at a glance</h2>
            </div>
            <Link className="admin-text-link" to="/admin/staff">
              {loading ? "…" : `${staffList.length} total`} →
            </Link>
          </div>
          {loading && <p className="admin-announcement-empty">Loading staff…</p>}
          {!loading && staffList.length === 0 && (
            <p className="admin-announcement-empty">No staff yet. Invite teachers from the Staff page.</p>
          )}
          <div className="admin-staff-list">
            {staffList.slice(0, 4).map((member) => (
              <div className="admin-staff-row" key={member.id}>
                <span className="admin-staff-avatar">{getInitials(member.full_name, member.email)}</span>
                <span className="admin-staff-details">
                  <strong>{member.full_name || member.email}</strong>
                  <small>{member.subject || "No subject set"}</small>
                </span>
                <span className={`admin-presence ${STATUS_CLASS[member.status] ?? ""}`}>
                  {STATUS_LABELS[member.status] ?? member.status}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}