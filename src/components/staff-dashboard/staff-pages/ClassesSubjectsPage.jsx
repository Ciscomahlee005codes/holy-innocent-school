import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "../../../Context/AuthContext.jsx";
import { supabase } from "../../../lib/supabase.js";
// ^ if this file sits directly in staff-dashboard/ (not in a pages/ folder), remove one "../" from each path

function plural(count, singular, pluralForm) {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

export default function ClassesSubjectsPage() {
  const { user } = useAuth();
  const userId = user?.id;

  const [assignments, setAssignments] = useState([]); // rows from teacher_assignments
  const [studentCounts, setStudentCounts] = useState({}); // class id -> number of active students
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [activeTab, setActiveTab] = useState("classes");
  const touchStartX = useRef(null);
  const classTabRef = useRef(null);
  const subjectTabRef = useRef(null);

  const loadAssignments = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError("");

    const [assignmentResult, studentResult] = await Promise.all([
      supabase
        .from("teacher_assignments")
        .select("class_id, subject_id, classes(id, name, sort_order), subjects(id, name)")
        .eq("teacher_id", userId),
      // The database only returns students in this teacher's classes
      supabase.from("students").select("id, class_id").eq("status", "active").limit(1000),
    ]);

    if (assignmentResult.error || studentResult.error) {
      console.error("My Classes & Subjects failed:", assignmentResult.error ?? studentResult.error);
      setError("Could not load your classes and subjects. Check your connection and try again.");
      setLoading(false);
      return;
    }

    const counts = {};
    (studentResult.data ?? []).forEach((student) => {
      if (student.class_id) counts[student.class_id] = (counts[student.class_id] ?? 0) + 1;
    });

    setAssignments(assignmentResult.data ?? []);
    setStudentCounts(counts);
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    loadAssignments();
  }, [loadAssignments]);

  // One card per class: its students and the subjects this teacher teaches there
  const classCards = useMemo(() => {
    const byClass = new Map();
    assignments.forEach((row) => {
      if (!row.classes || !row.subjects) return;
      const entry = byClass.get(row.class_id) ?? {
        id: row.class_id,
        name: row.classes.name,
        sortOrder: row.classes.sort_order,
        subjects: [],
      };
      entry.subjects.push(row.subjects.name);
      byClass.set(row.class_id, entry);
    });
    return [...byClass.values()]
      .map((entry) => ({ ...entry, subjects: entry.subjects.sort((a, b) => a.localeCompare(b)) }))
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [assignments]);

  // One card per subject: the classes where this teacher teaches it
  const subjectCards = useMemo(() => {
    const bySubject = new Map();
    assignments.forEach((row) => {
      if (!row.classes || !row.subjects) return;
      const entry = bySubject.get(row.subject_id) ?? { id: row.subject_id, name: row.subjects.name, classes: [] };
      entry.classes.push({ name: row.classes.name, sortOrder: row.classes.sort_order });
      bySubject.set(row.subject_id, entry);
    });
    return [...bySubject.values()]
      .map((entry) => ({
        ...entry,
        classes: entry.classes.sort((a, b) => a.sortOrder - b.sortOrder).map((c) => c.name),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [assignments]);

  /* ---------- Swipe and keyboard for the two tabs ---------- */

  function handleTouchStart(event) {
    touchStartX.current = event.touches[0]?.clientX ?? null;
  }

  function handleTouchEnd(event) {
    if (touchStartX.current === null) return;
    const touchEndX = event.changedTouches[0]?.clientX;
    const startX = touchStartX.current;
    touchStartX.current = null;
    if (touchEndX == null) return;

    const distance = startX - touchEndX;
    if (distance > 50) setActiveTab("subjects");
    if (distance < -50) setActiveTab("classes");
  }

  function handleTabKeyDown(event) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const nextTab = activeTab === "classes" ? "subjects" : "classes";
    setActiveTab(nextTab);
    (nextTab === "classes" ? classTabRef : subjectTabRef).current?.focus();
  }

  const noAssignments = !loading && !error && assignments.length === 0;

  const statusMessage = (
    <>
      {loading && <p className="sd-empty">Loading your classes and subjects…</p>}
      {error && (
        <p className="sd-empty" role="alert">
          {error}{" "}
          <button className="sd-link-btn" onClick={loadAssignments} type="button">
            Try again
          </button>
        </p>
      )}
      {noAssignments && (
        <p className="sd-empty">
          You have not been assigned any classes or subjects yet. Please ask the school administrator to assign
          them to you.
        </p>
      )}
    </>
  );

  return (
    <section className="sd-panel sd-page-panel sd-classes-subjects-page">
      <div className="sd-panel-heading">
        <div>
          <span className="sd-kicker">Your teaching assignments</span>
          <h3>My Classes &amp; Subjects</h3>
        </div>
      </div>
      <div className="sd-assignment-tabs" role="tablist" aria-label="My classes and subjects">
        <button
          aria-controls="sd-classes-panel"
          aria-selected={activeTab === "classes"}
          className={activeTab === "classes" ? "sd-assignment-tab sd-tab-active" : "sd-assignment-tab"}
          id="sd-classes-tab"
          onClick={() => setActiveTab("classes")}
          onKeyDown={handleTabKeyDown}
          ref={classTabRef}
          role="tab"
          tabIndex={activeTab === "classes" ? 0 : -1}
          type="button"
        >
          My Classes
        </button>
        <button
          aria-controls="sd-subjects-panel"
          aria-selected={activeTab === "subjects"}
          className={activeTab === "subjects" ? "sd-assignment-tab sd-tab-active" : "sd-assignment-tab"}
          id="sd-subjects-tab"
          onClick={() => setActiveTab("subjects")}
          onKeyDown={handleTabKeyDown}
          ref={subjectTabRef}
          role="tab"
          tabIndex={activeTab === "subjects" ? 0 : -1}
          type="button"
        >
          My Subjects
        </button>
      </div>
      <div className="sd-assignment-swipe-area" onTouchEnd={handleTouchEnd} onTouchStart={handleTouchStart}>
        <section
          aria-labelledby="sd-classes-tab"
          className="sd-assignment-panel"
          hidden={activeTab !== "classes"}
          id="sd-classes-panel"
          role="tabpanel"
          tabIndex={0}
        >
          <p className="sd-panel-copy">
            Classes assigned to you and the subjects you teach in each class. Swipe left to view subjects.
          </p>
          {statusMessage}
          <div className="sd-assignment-grid">
            {classCards.map((card) => (
              <article className="sd-assignment-card" key={card.id}>
                <div className="sd-assignment-card-heading">
                  <h4>{card.name}</h4>
                  <span>{plural(studentCounts[card.id] ?? 0, "student", "students")}</span>
                </div>
                <span className="sd-assignment-label">Assigned subjects</span>
                <div className="sd-chip-list">
                  {card.subjects.map((subject) => (
                    <span className="sd-chip" key={subject}>
                      {subject}
                    </span>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </section>
        <section
          aria-labelledby="sd-subjects-tab"
          className="sd-assignment-panel"
          hidden={activeTab !== "subjects"}
          id="sd-subjects-panel"
          role="tabpanel"
          tabIndex={0}
        >
          <p className="sd-panel-copy">
            Subjects assigned to you and the classes where you teach them. Swipe right to return to classes.
          </p>
          {statusMessage}
          <div className="sd-assignment-grid">
            {subjectCards.map((card) => (
              <article className="sd-assignment-card" key={card.id}>
                <div className="sd-assignment-card-heading">
                  <h4>{card.name}</h4>
                  <span>{plural(card.classes.length, "class", "classes")}</span>
                </div>
                <span className="sd-assignment-label">Assigned classes</span>
                <div className="sd-chip-list">
                  {card.classes.map((className) => (
                    <span className="sd-chip" key={className}>
                      {className}
                    </span>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>
    </section>
  );
}