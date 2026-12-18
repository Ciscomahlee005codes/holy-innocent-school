import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../../../Context/AuthContext.jsx";
import { supabase } from "../../../lib/supabase.js";
import { getStudentPhotoUrls } from "../../../lib/studentPhotos.js";
import {
  ATTENDANCE_MAX,
  NOTE_MAX,
  TEST_MAX,
  EXAM_MAX,
  calculateWeightedTotal,
  gradeFor,
} from "../../../lib/grading.js";
import { TERM_LABELS, useSchoolSettings } from "../../../hooks/useSchoolSettings.js";
import { useTeacherAssignments } from "../../../hooks/useTeacherAssignments.js";
// ^ if this file sits directly in staff-dashboard/ (not in a pages/ folder), remove one "../" from each path

const dateFormat = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short", year: "numeric" });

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

// "" = not entered yet (allowed in a draft). Otherwise a number from 0 to max.
function parseScore(raw, max) {
  if (raw === "" || raw == null) return { value: null, error: false };
  const number = Number(raw);
  if (!Number.isFinite(number) || number < 0 || number > max) return { value: null, error: true };
  return { value: Math.round(number * 100) / 100, error: false };
}

// "Submitted results" can open this page on a specific class + subject
const SELECTION_KEY = "sd-enter-results-selection";

function readSavedSelection() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(SELECTION_KEY) ?? "{}");
    return { classId: saved.classId ?? "", subjectId: saved.subjectId ?? "" };
  } catch {
    return { classId: "", subjectId: "" };
  }
}

export default function EnterResultsPage() {
  const { user } = useAuth();
  const settings = useSchoolSettings();
  const session = settings?.session;
  const term = settings?.term;
  const { assignments, loading: assignmentsLoading, error: assignmentsError, reload } =
    useTeacherAssignments(user?.id);

  const [initialSelection] = useState(readSavedSelection);
  const [selectedClassId, setSelectedClassId] = useState(initialSelection.classId);
  const [selectedSubjectId, setSelectedSubjectId] = useState(initialSelection.subjectId);

  useEffect(() => {
    sessionStorage.removeItem(SELECTION_KEY); // used once, then forgotten
  }, []);

  const [students, setStudents] = useState([]);
  const [sheet, setSheet] = useState(null); // the saved result sheet, or null if none yet
  const [entries, setEntries] = useState({}); // student id -> weighted component scores as typed
  const [dirty, setDirty] = useState(false);
  const [sheetLoading, setSheetLoading] = useState(false);
  const [sheetError, setSheetError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [photoUrls, setPhotoUrls] = useState({});

  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [notice, setNotice] = useState("");

  /* ---------- Class and subject choices (only this teacher's) ---------- */

  const classes = useMemo(() => {
    const byId = new Map();
    assignments.forEach((row) => {
      if (row.classes) byId.set(row.class_id, row.classes);
    });
    return [...byId.values()].sort((a, b) => a.sort_order - b.sort_order);
  }, [assignments]);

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

  /* ---------- Load the class list and any saved scores ---------- */

  useEffect(() => {
    if (!classId || !subjectId || !session || !term) return undefined;

    let active = true;
    setSheetLoading(true);
    setSheetError("");

    Promise.all([
      supabase
        .from("students")
        .select("id, full_name, registration_number, photo_path")
        .eq("class_id", classId)
        .eq("status", "active")
        .order("full_name"),
      supabase
        .from("results")
        .select(
          "id, status, review_note, reviewed_at, submitted_at, result_scores(student_id, attendance_score, note_score, test_score, ca_score, exam_score)"
        )
        .eq("class_id", classId)
        .eq("subject_id", subjectId)
        .eq("session", session)
        .eq("term", term)
        .maybeSingle(),
    ]).then(([studentResult, sheetResult]) => {
      if (!active) return;

      if (studentResult.error || sheetResult.error) {
        console.error("Enter results failed to load:", studentResult.error ?? sheetResult.error);
        setSheetError("Could not load this class. Check your connection and try again.");
        setSheetLoading(false);
        return;
      }

      const saved = {};
      (sheetResult.data?.result_scores ?? []).forEach((row) => {
        saved[row.student_id] = {
          attendance: row.attendance_score == null ? "" : String(row.attendance_score),
          note: row.note_score == null ? "" : String(row.note_score),
          test: row.test_score == null ? "" : String(row.test_score),
          exam: row.exam_score == null ? "" : String(row.exam_score),
        };
      });

      setStudents(studentResult.data ?? []);
      setSheet(sheetResult.data ?? null);
      setEntries(saved);
      setDirty(false);
      setSheetLoading(false);
    });

    return () => {
      active = false;
    };
  }, [classId, subjectId, session, term, reloadKey]);

  // Photos for this class
  useEffect(() => {
    const paths = students.map((student) => student.photo_path).filter(Boolean);
    if (paths.length === 0) return undefined;
    let active = true;
    getStudentPhotoUrls(paths).then((urls) => {
      if (active) setPhotoUrls((current) => ({ ...current, ...urls }));
    });
    return () => {
      active = false;
    };
  }, [students]);

  /* ---------- Editing ---------- */

  const status = sheet?.status ?? "draft";
  const editable = status === "draft" || status === "returned";

  function updateEntry(studentId, field, value) {
    setEntries((current) => ({
      ...current,
      [studentId]: { attendance: "", note: "", test: "", exam: "", ...current[studentId], [field]: value },
    }));
    setDirty(true);
    setNotice("");
    setSaveError("");
  }

  // Switching class or subject with unsaved scores asks first
  function guarded(change) {
    return (event) => {
      if (dirty && !window.confirm("You have unsaved scores. Switch without saving?")) return;
      setNotice("");
      setSaveError("");
      change(event.target.value);
    };
  }

  const rows = students.map((student) => {
    const entry = entries[student.id] ?? { attendance: "", note: "", test: "", exam: "" };
    const attendance = parseScore(entry.attendance, ATTENDANCE_MAX);
    const note = parseScore(entry.note, NOTE_MAX);
    const test = parseScore(entry.test, TEST_MAX);
    const exam = parseScore(entry.exam, EXAM_MAX);
    const total = calculateWeightedTotal({
      attendance: attendance.value,
      note: note.value,
      test: test.value,
      exam: exam.value,
    });
    return { student, entry, attendance, note, test, exam, total };
  });

  const isSeniorClass = /^SSS?[1-3]/i.test((selectedClass?.name ?? "").replace(/\s+/g, ""));
  const hasInvalid = rows.some(
    (row) => row.attendance.error || row.note.error || row.test.error || row.exam.error
  );
  const scoredCount = rows.filter(
    (row) =>
      row.attendance.value != null &&
      row.note.value != null &&
      row.test.value != null &&
      row.exam.value != null
  ).length;
  const missingCount = rows.length - scoredCount;
  const partialCount = rows.filter((row) => {
    const values = [row.attendance.value, row.note.value, row.test.value, row.exam.value];
    return values.some((value) => value != null) && values.some((value) => value == null);
  }).length;

  /* ---------- Saving ---------- */

  // Creates the sheet on first save, then saves every typed score. Returns the sheet id.
  async function saveScores() {
    let sheetId = sheet?.id;

    if (!sheetId) {
      const { data, error } = await supabase
        .from("results")
        .insert({ class_id: classId, subject_id: subjectId, session, term, status: "draft" })
        .select("id")
        .single();

      if (error) {
        if (error.code !== "23505") throw error;
        // Someone already created it a moment ago: use that one
        const { data: existing, error: lookupError } = await supabase
          .from("results")
          .select("id")
          .eq("class_id", classId)
          .eq("subject_id", subjectId)
          .eq("session", session)
          .eq("term", term)
          .single();
        if (lookupError) throw lookupError;
        sheetId = existing.id;
      } else {
        sheetId = data.id;
      }
    }

    const alreadySaved = new Set((sheet?.result_scores ?? []).map((row) => row.student_id));
    const toSave = [];
    const toClear = [];
    rows.forEach(({ student, attendance, note, test, exam }) => {
      if (
        attendance.value == null &&
        note.value == null &&
        test.value == null &&
        exam.value == null
      ) {
        if (alreadySaved.has(student.id)) toClear.push(student.id);
      } else {
        toSave.push({
          result_id: sheetId,
          student_id: student.id,
          attendance_score: attendance.value,
          note_score: note.value,
          test_score: test.value,
          ca_score:
            attendance.value == null || note.value == null || test.value == null
              ? null
              : attendance.value + note.value + test.value,
          exam_score: exam.value,
        });
      }
    });

    if (toSave.length > 0) {
      const { error } = await supabase.from("result_scores").upsert(toSave, { onConflict: "result_id,student_id" });
      if (error) throw error;
    }
    if (toClear.length > 0) {
      const { error } = await supabase
        .from("result_scores")
        .delete()
        .eq("result_id", sheetId)
        .in("student_id", toClear);
      if (error) throw error;
    }
    return sheetId;
  }

  async function handleSaveDraft() {
    setSaveError("");
    setNotice("");
    if (hasInvalid) {
      setSaveError("Some scores are out of range. Fix the red boxes first.");
      return;
    }

    setBusy(true);
    try {
      await saveScores();
      setNotice("Draft saved. Only you can see it until you submit.");
      setReloadKey((key) => key + 1);
    } catch (error) {
      console.error("Save draft failed:", error);
      setSaveError("Could not save. Check your connection and try again.");
    }
    setBusy(false);
  }

  async function handleSubmit() {
    setSaveError("");
    setNotice("");
    if (hasInvalid) {
      setSaveError("Some scores are out of range. Fix the red boxes first.");
      return;
    }
    if (isSeniorClass && partialCount > 0) {
      setSaveError(
        `Complete all four scores for each student taking this subject (${partialCount} incomplete). Leave all scores blank for students who do not take it.`
      );
      return;
    }
    if (isSeniorClass && scoredCount === 0) {
      setSaveError("Enter complete scores for at least one student before submitting this result.");
      return;
    }
    if (!isSeniorClass && missingCount > 0) {
      setSaveError(
        `Enter Attendance, Note, Test and Exam scores for every student before submitting (${missingCount} still missing).`
      );
      return;
    }
    const confirmed = window.confirm(
      `Submit ${selectedSubject?.name} results for ${selectedClass?.name} to the administrator?\n\n` +
        `You will not be able to change them unless the administrator sends them back.` +
        (isSeniorClass ? "\n\nStudents with all scores left blank will be omitted from this result." : "")
    );
    if (!confirmed) return;

    setBusy(true);
    try {
      const sheetId = await saveScores();
      const { data, error } = await supabase
        .from("results")
        .update({ status: "pending" })
        .eq("id", sheetId)
        .in("status", ["draft", "returned"])
        .select("id");
      if (error) throw error;
      if (!data?.length) throw new Error("The sheet could not be submitted.");

      setNotice("Submitted. The administrator will review these results.");
      setReloadKey((key) => key + 1);
    } catch (error) {
      console.error("Submit failed:", error);
      setSaveError("Could not submit. Your scores may not be saved, so try Save draft first, then submit again.");
    }
    setBusy(false);
  }

  /* ---------- Page ---------- */

  const noAssignments = !assignmentsLoading && !assignmentsError && assignments.length === 0;

  let banner = null;
  if (sheet && status === "returned") {
    banner = {
      className: "sd-sheet-banner sd-sheet-banner-returned",
      text: `Sent back by the administrator${sheet.review_note ? `: “${sheet.review_note}”` : "."} Fix the scores and submit again.`,
    };
  } else if (status === "pending") {
    banner = {
      className: "sd-sheet-banner sd-sheet-banner-locked",
      text: `Submitted${sheet.submitted_at ? ` on ${dateFormat.format(new Date(sheet.submitted_at))}` : ""}. Waiting for the administrator to review. Scores are locked.`,
    };
  } else if (status === "approved") {
    banner = {
      className: "sd-sheet-banner sd-sheet-banner-locked",
      text: `Approved${sheet.reviewed_at ? ` on ${dateFormat.format(new Date(sheet.reviewed_at))}` : ""}. Scores are locked.`,
    };
  }

  const statusLabel = { draft: sheet ? "Draft" : "Not started", returned: "Sent back", pending: "Submitted", approved: "Approved" }[status];

  return (
    <section className="sd-panel sd-page-panel sd-enter-results-page">
      <div className="sd-panel-heading">
        <div>
          <span className="sd-kicker">Attendance · note · test · exam</span>
          <h3>Enter student results</h3>
        </div>
        {selectedClass && selectedSubject && <span className="sd-demo-pill">{statusLabel}</span>}
      </div>

      {assignmentsLoading && <p className="sd-empty">Loading your classes…</p>}
      {assignmentsError && (
        <p className="sd-empty" role="alert">
          {assignmentsError}{" "}
          <button className="sd-link-btn" onClick={reload} type="button">
            Try again
          </button>
        </p>
      )}
      {noAssignments && (
        <p className="sd-empty">
          You have not been assigned any classes or subjects yet, so there is nothing to enter. Please ask the
          administrator to assign them to you.
        </p>
      )}

      {!assignmentsLoading && !assignmentsError && assignments.length > 0 && (
        <>
          <div className="sd-score-controls">
            <label>
              Class
              <select onChange={guarded(setSelectedClassId)} value={classId}>
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Subject
              <select onChange={guarded(setSelectedSubjectId)} value={subjectId}>
                {subjectsForClass.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <p>
              {settings ? `${TERM_LABELS[term]}, ${session} · ` : ""}
              Attendance 10% · Note 10% · Test 20% · Exam 60% · Total is calculated automatically
            </p>
          </div>
          {isSeniorClass && (
            <p className="sd-sheet-message">
              For SS1–SS3, enter all four scores for students taking this subject. Leave every score blank for
              students who do not take it; they will be left off the submitted result.
            </p>
          )}

          {banner && <p className={banner.className}>{banner.text}</p>}
          {sheetError && (
            <p className="sd-empty" role="alert">
              {sheetError}{" "}
              <button className="sd-link-btn" onClick={() => setReloadKey((key) => key + 1)} type="button">
                Try again
              </button>
            </p>
          )}
          {sheetLoading && <p className="sd-empty">Loading students…</p>}

          {!sheetLoading && !sheetError && (
            <>
              <div className="sd-table-scroll sd-entry-table-wrap">
                <table
                  aria-label={`${selectedClass?.name ?? "Class"} ${selectedSubject?.name ?? "subject"} results`}
                  className="sd-table sd-entry-table"
                >
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Registration no.</th>
                      <th>Attendance / {ATTENDANCE_MAX}</th>
                      <th>Note / {NOTE_MAX}</th>
                      <th>Test / {TEST_MAX}</th>
                      <th>Exam / {EXAM_MAX}</th>
                      <th>Total / 100</th>
                      <th>Grade</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(({ student, entry, attendance, note, test, exam, total }) => (
                      <tr key={student.id}>
                        <td>
                          <span className="sd-student-cell">
                            <StudentPhoto name={student.full_name} url={photoUrls[student.photo_path]} />
                            <strong>{student.full_name}</strong>
                          </span>
                        </td>
                        <td>{student.registration_number}</td>
                        <td>
                          <input
                            aria-invalid={attendance.error}
                            aria-label={`${student.full_name} attendance score`}
                            className={attendance.error ? "sd-invalid" : undefined}
                            disabled={!editable || busy}
                            inputMode="decimal"
                            max={ATTENDANCE_MAX}
                            min="0"
                            onChange={(event) => updateEntry(student.id, "attendance", event.target.value)}
                            step="any"
                            type="number"
                            value={entry.attendance}
                          />
                        </td>
                        <td>
                          <input
                            aria-invalid={note.error}
                            aria-label={`${student.full_name} note score`}
                            className={note.error ? "sd-invalid" : undefined}
                            disabled={!editable || busy}
                            inputMode="decimal"
                            max={NOTE_MAX}
                            min="0"
                            onChange={(event) => updateEntry(student.id, "note", event.target.value)}
                            step="any"
                            type="number"
                            value={entry.note}
                          />
                        </td>
                        <td>
                          <input
                            aria-invalid={test.error}
                            aria-label={`${student.full_name} test score`}
                            className={test.error ? "sd-invalid" : undefined}
                            disabled={!editable || busy}
                            inputMode="decimal"
                            max={TEST_MAX}
                            min="0"
                            onChange={(event) => updateEntry(student.id, "test", event.target.value)}
                            step="any"
                            type="number"
                            value={entry.test}
                          />
                        </td>
                        <td>
                          <input
                            aria-invalid={exam.error}
                            aria-label={`${student.full_name} exam score`}
                            className={exam.error ? "sd-invalid" : undefined}
                            disabled={!editable || busy}
                            inputMode="decimal"
                            max={EXAM_MAX}
                            min="0"
                            onChange={(event) => updateEntry(student.id, "exam", event.target.value)}
                            step="any"
                            type="number"
                            value={entry.exam}
                          />
                        </td>
                        <td>
                          <strong>{total ?? "—"}</strong>
                        </td>
                        <td>
                          <span className={`sd-grade sd-grade-${gradeFor(total).toLowerCase()}`}>
                            {gradeFor(total)}
                          </span>
                        </td>
                      </tr>
                    ))}
                    {students.length === 0 && (
                      <tr>
                        <td className="sd-table-empty" colSpan="8">
                          No students are enrolled in this class yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              {students.length > 0 && (
                <div className="sd-sheet-actions">
                  {editable ? (
                    <>
                      <button
                        className="sd-secondary-btn"
                        disabled={busy || !dirty}
                        onClick={handleSaveDraft}
                        type="button"
                      >
                        {busy ? "Saving…" : "Save draft"}
                      </button>
                      <button className="sd-primary-btn" disabled={busy} onClick={handleSubmit} type="button">
                        {busy ? "Please wait…" : "Submit for review"}
                      </button>
                    </>
                  ) : null}
                  <span className="sd-sheet-message">
                    {scoredCount} of {students.length} students scored{dirty ? " · unsaved changes" : ""}
                  </span>
                </div>
              )}
              {saveError && (
                <p className="sd-sheet-message sd-sheet-message-error" role="alert">
                  {saveError}
                </p>
              )}
              {notice && (
                <p className="sd-sheet-message" role="status">
                  {notice}
                </p>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}