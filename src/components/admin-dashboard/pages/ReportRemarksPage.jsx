import { useEffect, useState } from "react";
import { TERM_LABELS, useSchoolSettings } from "../../../hooks/useSchoolSettings.js";
import { supabase } from "../../../lib/supabase.js";
import ReportRemarks from "./ReportRemarks.jsx";

export default function ReportRemarksPage() {
  const settings = useSchoolSettings();
  const [classes, setClasses] = useState([]);
  const [classId, setClassId] = useState("");
  const [session, setSession] = useState("");
  const [term, setTerm] = useState("");
  const [students, setStudents] = useState([]);
  const [loadingClasses, setLoadingClasses] = useState(true);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (settings) {
      setSession(settings.session);
      setTerm(settings.term);
    }
  }, [settings]);

  useEffect(() => {
    let active = true;
    supabase
      .from("classes")
      .select("id, name")
      .order("sort_order")
      .then(({ data, error: queryError }) => {
        if (!active) return;
        if (queryError) {
          console.error("Load classes for report remarks failed:", queryError);
          setError("Could not load classes. Check your connection and try again.");
        } else {
          setClasses(data ?? []);
        }
        setLoadingClasses(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!classId) {
      setStudents([]);
      return undefined;
    }

    let active = true;
    setLoadingStudents(true);
    setError("");
    supabase
      .from("students")
      .select("id, full_name")
      .eq("class_id", classId)
      .order("full_name")
      .then(({ data, error: queryError }) => {
        if (!active) return;
        if (queryError) {
          console.error("Load students for report remarks failed:", queryError);
          setError("Could not load students for this class. Check your connection and try again.");
          setStudents([]);
        } else {
          setStudents((data ?? []).map((student) => ({ id: student.id, name: student.full_name })));
        }
        setLoadingStudents(false);
      });

    return () => {
      active = false;
    };
  }, [classId]);

  const selectedClass = classes.find((schoolClass) => schoolClass.id === classId);

  return (
    <section
      aria-labelledby="admin-report-remarks-title"
      className="admin-panel admin-report-remarks-page"
    >
      <div className="admin-panel-heading">
        <div>
          <span className="admin-eyebrow">ACADEMIC MANAGEMENT</span>
          <h2 id="admin-report-remarks-title">Report card remarks</h2>
          <p>Review class teacher comments and add the principal’s comments and signature.</p>
        </div>
      </div>

      <div className="admin-report-remarks-filters">
        <label className="admin-report-remarks-field">
          <span>Class</span>
          <select
            className="admin-report-remarks-control"
            disabled={loadingClasses}
            onChange={(event) => setClassId(event.target.value)}
            value={classId}
          >
            <option value="">{loadingClasses ? "Loading classes…" : "Select a class"}</option>
            {classes.map((schoolClass) => (
              <option key={schoolClass.id} value={schoolClass.id}>{schoolClass.name}</option>
            ))}
          </select>
        </label>
        <label className="admin-report-remarks-field">
          <span>Session</span>
          <input
            className="admin-report-remarks-control"
            onChange={(event) => setSession(event.target.value)}
            placeholder="e.g. 2026/2027"
            value={session}
          />
        </label>
        <label className="admin-report-remarks-field">
          <span>Term</span>
          <select
            className="admin-report-remarks-control"
            onChange={(event) => setTerm(event.target.value)}
            value={term}
          >
            <option value="">Select a term</option>
            {Object.entries(TERM_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>
      </div>

      {error && <p className="admin-report-remarks-error" role="alert">{error}</p>}
      {loadingStudents && (
        <p aria-live="polite" className="admin-report-remarks-state">Loading students…</p>
      )}
      {!loadingClasses && !error && !loadingStudents &&
        (!selectedClass || !session.trim() || !term) && (
          <div className="admin-report-remarks-empty">
            <span aria-hidden="true">✎</span>
            <strong>Choose a class, session, and term</strong>
            <p>Your report card comments and signature tools will appear here.</p>
          </div>
        )}
      {selectedClass && session.trim() && term && !loadingStudents && !error && (
        <ReportRemarks
          classId={selectedClass.id}
          classLabel={selectedClass.name}
          session={session.trim()}
          students={students}
          term={term}
        />
      )}
    </section>
  );
}
