import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "../../../Context/AuthContext.jsx";
import { supabase } from "../../../lib/supabase.js";
import { getStudentPhotoUrls } from "../../../lib/studentPhotos.js";
import { useSchoolSettings } from "../../../hooks/useSchoolSettings.js";
// ^ if this file sits directly in staff-dashboard/ (not in a pages/ folder), remove one "../" from each path

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function getInitials(name) {
  const parts = (name || "?").trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "?";
}

// Round picture: the photo if there is one, otherwise initials
function StudentPhoto({ name, url }) {
  return (
    <span className="sd-photo">
      {url ? <img alt="" src={url} /> : <span aria-hidden="true">{getInitials(name)}</span>}
    </span>
  );
}

export default function DashboardPage({ setPage }) {
  const { user, profile } = useAuth();
  const settings = useSchoolSettings();
  const term = settings?.term;
  const session = settings?.session;

  const [assignments, setAssignments] = useState([]);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [selectedClassId, setSelectedClassId] = useState("");
  const [selectedSubjectId, setSelectedSubjectId] = useState("");
  const [sheet, setSheet] = useState({ loading: false, totals: {} });
  const [photoUrls, setPhotoUrls] = useState({});

  const userId = user?.id;

  const loadOverview = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError("");

    // 1. The classes and subjects this teacher is assigned to
    const { data: rows, error: assignmentError } = await supabase
      .from("teacher_assignments")
      .select("class_id, subject_id, classes(id, name, sort_order), subjects(id, name)")
      .eq("teacher_id", userId);

    if (assignmentError) {
      setError("Could not load your classes. Check your connection and try again.");
      setLoading(false);
      return;
    }

    // 2. The active students in those classes
    const classIds = [...new Set((rows ?? []).map((row) => row.class_id))];
    let studentRows = [];
    if (classIds.length > 0) {
      const { data, error: studentError } = await supabase
        .from("students")
        .select("id, full_name, registration_number, class_id, photo_path, created_at, classes(name)")
        .in("class_id", classIds)
        .eq("status", "active")
        .order("created_at", { ascending: false })
        .limit(1000);

      if (studentError) {
        setError("Could not load your students. Check your connection and try again.");
        setLoading(false);
        return;
      }
      studentRows = data ?? [];
    }

    setAssignments(rows ?? []);
    setStudents(studentRows);
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  // Classes this teacher teaches, in school order (JSS 1 ... SS 3)
  const classes = useMemo(() => {
    const byId = new Map();
    assignments.forEach((row) => {
      if (row.classes) byId.set(row.class_id, row.classes);
    });
    return [...byId.values()].sort((a, b) => a.sort_order - b.sort_order);
  }, [assignments]);

  const subjectCount = useMemo(
    () => new Set(assignments.map((row) => row.subject_id)).size,
    [assignments]
  );

  // Selected class and subject, falling back to the first valid choice
  const classId = classes.some((c) => c.id === selectedClassId) ? selectedClassId : classes[0]?.id ?? "";
  const subjectsForClass = useMemo(
    () =>
      assignments
        .filter((row) => row.class_id === classId && row.subjects)
        .map((row) => row.subjects)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [assignments, classId]
  );
  const subjectId = subjectsForClass.some((s) => s.id === selectedSubjectId)
    ? selectedSubjectId
    : subjectsForClass[0]?.id ?? "";

  const selectedClass = classes.find((c) => c.id === classId);
  const selectedSubject = subjectsForClass.find((s) => s.id === subjectId);

  const classStudents = useMemo(
    () =>
      students
        .filter((student) => student.class_id === classId)
        .sort((a, b) => a.full_name.localeCompare(b.full_name)),
    [students, classId]
  );

  // Scores already entered for this class + subject in the current term
  useEffect(() => {
    if (!classId || !subjectId || !session || !term) {
      setSheet({ loading: false, totals: {} });
      return undefined;
    }

    let active = true;
    setSheet((current) => ({ ...current, loading: true }));

    supabase
      .from("results")
      .select("id, result_scores(student_id, total)")
      .eq("class_id", classId)
      .eq("subject_id", subjectId)
      .eq("session", session)
      .eq("term", term)
      .maybeSingle()
      .then(({ data }) => {
        if (!active) return;
        const totals = {};
        (data?.result_scores ?? []).forEach((row) => {
          totals[row.student_id] = row.total;
        });
        setSheet({ loading: false, totals });
      });

    return () => {
      active = false;
    };
  }, [classId, subjectId, session, term]);

  const scoreValues = Object.values(sheet.totals).filter((total) => total != null).map(Number);
  const classAverage = scoreValues.length
    ? (scoreValues.reduce((sum, value) => sum + value, 0) / scoreValues.length).toFixed(1)
    : null;

  // Photos for the students shown on this page
  const recentStudents = students.slice(0, 4);
  const quickStudents = classStudents.slice(0, 3);
  const photoKey = [...quickStudents, ...recentStudents]
    .map((student) => student.photo_path)
    .filter(Boolean)
    .join("|");

  useEffect(() => {
    if (!photoKey) return undefined;
    let active = true;
    getStudentPhotoUrls(photoKey.split("|")).then((urls) => {
      if (active) setPhotoUrls((current) => ({ ...current, ...urls }));
    });
    return () => {
      active = false;
    };
  }, [photoKey]);

  const firstName = profile?.full_name?.trim().split(/\s+/)[0] || "Teacher";
  const show = (value) => (loading ? "…" : value);
  const noAssignments = !loading && !error && assignments.length === 0;

  return (
    <>
      <section className="sd-welcome">
        <div>
          <p className="sd-kicker">
            {new Intl.DateTimeFormat("en-NG", {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            }).format(new Date())}
          </p>
          <h2>
            {greeting()}, {firstName}.
          </h2>
          <p>Here’s what’s happening in your classes today.</p>
        </div>
        <button className="sd-primary-btn" onClick={() => setPage("enter-results")} type="button">
          Enter results <span>＋</span>
        </button>
      </section>

      {error && (
        <section className="sd-panel">
          <p className="sd-empty" role="alert">
            {error}{" "}
            <button className="sd-link-btn" onClick={loadOverview} type="button">
              Try again
            </button>
          </p>
        </section>
      )}

      {noAssignments && (
        <section className="sd-panel">
          <p className="sd-empty">
            You have not been assigned any classes yet. Please ask the school administrator to assign your classes
            and subjects.
          </p>
        </section>
      )}

      <section className="sd-stat-grid" aria-label="Your summary">
        <article className="sd-stat-card">
          <span className="sd-stat-icon">♧</span>
          <span className="sd-stat-label">My students</span>
          <strong>{show(students.length)}</strong>
          <small>
            Across {show(classes.length)} {classes.length === 1 ? "class" : "classes"}
          </small>
        </article>
        <article className="sd-stat-card">
          <span className="sd-stat-icon">▦</span>
          <span className="sd-stat-label">My classes</span>
          <strong>{show(classes.length)}</strong>
          <small>{classes.length ? classes.map((c) => c.name).join(", ") : "None assigned yet"}</small>
        </article>
        <article className="sd-stat-card">
          <span className="sd-stat-icon">▤</span>
          <span className="sd-stat-label">My subjects</span>
          <strong>{show(subjectCount)}</strong>
          <small>Available for result entry</small>
        </article>
        <article className="sd-stat-card">
          <span className="sd-stat-icon">↗</span>
          <span className="sd-stat-label">Class average</span>
          <strong>{loading || sheet.loading ? "…" : classAverage ? `${classAverage}%` : "—"}</strong>
          <small>
            {selectedClass && selectedSubject
              ? classAverage
                ? `${selectedClass.name} · ${selectedSubject.name}`
                : "No scores entered yet this term"
              : "Choose a class and subject"}
          </small>
        </article>
      </section>

      <div className="sd-overview-grid">
        <section className="sd-panel sd-score-panel">
          <div className="sd-panel-heading">
            <div>
              <span className="sd-kicker">Quick entry</span>
              <h3>Record class results</h3>
            </div>
            <button className="sd-link-btn" onClick={() => setPage("enter-results")} type="button">
              Open scorebook <span>→</span>
            </button>
          </div>
          <p className="sd-panel-copy">
            Choose a class and subject to review continuous assessment and exam scores
            {settings ? ` for the ${settings.term} term, ${settings.session}` : ""}.
          </p>
          <div className="sd-select-row">
            <label>
              Class
              <select
                disabled={classes.length === 0}
                onChange={(event) => setSelectedClassId(event.target.value)}
                value={classId}
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Subject
              <select
                disabled={subjectsForClass.length === 0}
                onChange={(event) => setSelectedSubjectId(event.target.value)}
                value={subjectId}
              >
                {subjectsForClass.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="sd-quick-list">
            {quickStudents.map((student) => {
              const total = sheet.totals[student.id];
              return (
                <div className="sd-quick-row" key={student.id}>
                  <StudentPhoto name={student.full_name} url={photoUrls[student.photo_path]} />
                  <span className="sd-quick-name">
                    {student.full_name}
                    <small>{student.registration_number}</small>
                  </span>
                  <strong>
                    {sheet.loading ? "…" : total ?? "—"}
                    <small> / 100</small>
                  </strong>
                </div>
              );
            })}
            {!loading && classId && classStudents.length === 0 && (
              <p className="sd-empty">No students are enrolled in this class yet.</p>
            )}
          </div>
        </section>

        <section className="sd-panel sd-actions-panel">
          <div className="sd-panel-heading">
            <div>
              <span className="sd-kicker">Shortcuts</span>
              <h3>Quick links</h3>
            </div>
          </div>
          <button className="sd-action-link" onClick={() => setPage("students")} type="button">
            <span className="sd-action-icon">♧</span>
            <span>
              My students<small>View student records</small>
            </span>
            <b>→</b>
          </button>
          <button className="sd-action-link" onClick={() => setPage("submitted-results")} type="button">
            <span className="sd-action-icon">▧</span>
            <span>
              Submitted results<small>Review result submissions</small>
            </span>
            <b>→</b>
          </button>
          <button className="sd-action-link" onClick={() => setPage("classes-subjects")} type="button">
            <span className="sd-action-icon">▦</span>
            <span>
              My classes &amp; subjects<small>View teaching assignments</small>
            </span>
            <b>→</b>
          </button>
        </section>
      </div>

      <section className="sd-panel sd-recent-panel">
        <div className="sd-panel-heading">
          <div>
            <span className="sd-kicker">Newest enrolments</span>
            <h3>Student records</h3>
          </div>
          <button className="sd-link-btn" onClick={() => setPage("students")} type="button">
            View all students <span>→</span>
          </button>
        </div>
        <div className="sd-quick-list">
          {recentStudents.map((student) => (
            <div className="sd-quick-row" key={student.id}>
              <StudentPhoto name={student.full_name} url={photoUrls[student.photo_path]} />
              <span className="sd-quick-name">
                {student.full_name}
                <small>{student.registration_number}</small>
              </span>
              <strong>{student.classes?.name ?? "—"}</strong>
            </div>
          ))}
          {!loading && !error && recentStudents.length === 0 && (
            <p className="sd-empty">No students in your classes yet.</p>
          )}
        </div>
      </section>
    </>
  );
} 