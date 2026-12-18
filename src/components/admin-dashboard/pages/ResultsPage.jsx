import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "../../../lib/supabase.js";
import { getStudentPhotoUrls } from "../../../lib/studentPhotos.js";
import { useSchoolSettings } from "../../../hooks/useSchoolSettings.js";
import ReportRemarks from "./ReportRemarks.jsx";
import {
  ATTENDANCE_MAX,
  EXAM_MAX,
  NOTE_MAX,
  TEST_MAX,
  calculateWeightedTotal,
} from "../../../lib/grading.js";

const STATUS_TABS = [
  { value: "pending", label: "Awaiting review", badge: "Needs review", count: "awaiting review" },
  { value: "approved", label: "Approved", badge: "Approved", count: "approved" },
  { value: "returned", label: "Sent back", badge: "Sent back", count: "sent back" },
  { value: "all", label: "All submitted", badge: "", count: "submitted" },
];

const EMPTY_TEXT = {
  pending: "No results are awaiting review.",
  approved: "No results have been approved yet.",
  returned: "No results have been sent back.",
  all: "No results have been submitted yet.",
};

const TERM_LABELS = { first: "First term", second: "Second term", third: "Third term" };
const SCORE_FIELDS = [
  { key: "attendance_score", label: "Attendance", max: ATTENDANCE_MAX },
  { key: "note_score", label: "Note", max: NOTE_MAX },
  { key: "test_score", label: "Test", max: TEST_MAX },
  { key: "exam_score", label: "Exam", max: EXAM_MAX },
];

// teacher:profiles!submitted_by picks the right link (results points to profiles twice)
const RESULT_COLUMNS = `
  id, class_id, subject_id, session, term, status, submitted_at, reviewed_at, review_note,
  classes(name),
  subjects(name),
  teacher:profiles!submitted_by(full_name, email),
  result_scores(count)
`;

const EMPTY_PROGRESS = { expected: new Map(), recorded: new Map(), classes: new Map(), error: false };

const dateFormat = new Intl.DateTimeFormat("en-NG", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

function formatDate(value) {
  return value ? dateFormat.format(new Date(value)) : "—";
}

function getInitials(name) {
  return (name || "?").trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "?";
}

function show(value) {
  return value == null ? "—" : value;
}

// Common Nigerian secondary school bands. Change here if the school uses a different scale.
function gradeFor(total) {
  if (total == null) return "—";
  if (total >= 70) return "A";
  if (total >= 60) return "B";
  if (total >= 50) return "C";
  if (total >= 45) return "D";
  if (total >= 40) return "E";
  return "F";
}

function summarize(rows) {
  const totals = rows.map((row) => row.total).filter((total) => total != null).map(Number);
  if (totals.length === 0) return null;
  const sum = totals.reduce((a, b) => a + b, 0);
  return {
    average: (sum / totals.length).toFixed(1),
    highest: Math.max(...totals),
    lowest: Math.min(...totals),
  };
}

// Subjects a class takes that have no submitted sheet (pending, approved or sent back) for that term.
// Returns null when we cannot tell (no subjects set up for the class, or the check failed).
function getMissing(progress, classId, session, term) {
  const expected = progress.expected.get(classId);
  if (progress.error || !expected || expected.size === 0) return null;
  const recorded = progress.recorded.get(`${classId}|${session}|${term}`);
  const missing = [...expected]
    .filter(([subjectId]) => !recorded?.has(subjectId))
    .map(([, name]) => name)
    .sort((a, b) => a.localeCompare(b));
  return { expected: expected.size, missing };
}

export default function ResultsPage() {
  const settings = useSchoolSettings();
  const [statusFilter, setStatusFilter] = useState("pending");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState(EMPTY_PROGRESS);

  const [openId, setOpenId] = useState(null);
  const [scoresById, setScoresById] = useState({});
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [studentPhotoUrls, setStudentPhotoUrls] = useState({});
  const [editingId, setEditingId] = useState(null);
  const [draftScores, setDraftScores] = useState({});

  const requestRef = useRef(0);

  const loadResults = useCallback(async (status) => {
    const requestId = ++requestRef.current;
    setLoading(true);
    setError("");

    let request = supabase.from("results").select(RESULT_COLUMNS);
    request = status === "all" ? request.neq("status", "draft") : request.eq("status", status);
    const { data, error: queryError } = await request.order("submitted_at", { ascending: false });

    if (requestId !== requestRef.current) return; // a newer tab click took over

    if (queryError) {
      setError("Could not load result submissions. Check your connection and try again.");
      setResults([]);
    } else {
      setResults(data ?? []);
    }
    setLoading(false);
  }, []);

  // Which subjects each class takes, and which have a submitted sheet. Not critical: if it fails the list still works.
  const loadProgress = useCallback(async () => {
    const [classResult, subjectResult, ruleResult, sheetResult] = await Promise.all([
      supabase.from("classes").select("id, name, sort_order"),
      supabase.from("class_subjects").select("class_id, subjects(id, name)"),
      supabase.from("department_subjects").select("class_id, subjects(id, name)"),
      supabase.from("results").select("class_id, subject_id, session, term").neq("status", "draft"),
    ]);

    const failed = classResult.error ?? subjectResult.error ?? ruleResult.error ?? sheetResult.error;
    if (failed) {
      console.error("Missing-subject check failed:", failed);
      setProgress({ ...EMPTY_PROGRESS, error: true });
      return;
    }

    const expected = new Map(); // class id -> Map(subject id -> subject name)
    const add = (classId, subject) => {
      if (!classId || !subject?.id) return;
      if (!expected.has(classId)) expected.set(classId, new Map());
      expected.get(classId).set(subject.id, subject.name);
    };
    (subjectResult.data ?? []).forEach((row) => add(row.class_id, row.subjects));
    (ruleResult.data ?? []).forEach((row) => add(row.class_id, row.subjects)); // department subjects (SS classes)

    const classes = new Map(
      (classResult.data ?? []).map((row) => [row.id, { name: row.name, sortOrder: row.sort_order ?? 0 }])
    );

    const recorded = new Map(); // "class|session|term" -> Set(subject ids)
    (sheetResult.data ?? []).forEach((row) => {
      const key = `${row.class_id}|${row.session}|${row.term}`;
      if (!recorded.has(key)) recorded.set(key, new Set());
      recorded.get(key).add(row.subject_id);
    });

    setProgress({ expected, recorded, classes, error: false });
  }, []);

  useEffect(() => {
    loadResults(statusFilter);
    loadProgress();
  }, [loadResults, loadProgress, statusFilter]);

  function changeTab(value) {
    setStatusFilter(value);
    setOpenId(null);
    setEditingId(null);
    setDraftScores({});
    setActionError("");
    setNotice("");
  }

  // Search across class, subject, teacher, term, session and status
  const visibleResults = useMemo(() => {
    const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (tokens.length === 0) return results;
    return results.filter((result) => {
      const haystack = [
        result.classes?.name,
        result.subjects?.name,
        result.teacher?.full_name,
        result.teacher?.email,
        TERM_LABELS[result.term],
        result.session,
        result.status,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return tokens.every((token) => haystack.includes(token));
    });
  }, [results, query]);

  // Classes that still have subjects with no submitted sheet this term
  const termSummary = useMemo(() => {
    if (!settings || progress.error) return null;
    const classes = [...progress.classes.entries()]
      .map(([classId, info]) => {
        const missing = getMissing(progress, classId, settings.session, settings.term);
        return missing ? { classId, name: info.name, sortOrder: info.sortOrder, ...missing } : null;
      })
      .filter(Boolean)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const incomplete = classes.filter((c) => c.missing.length > 0);
    return {
      incomplete,
      totalMissing: incomplete.reduce((sum, c) => sum + c.missing.length, 0),
      hasClasses: classes.length > 0,
    };
  }, [progress, settings]);

  async function toggleOpen(result) {
    if (openId === result.id) {
      setOpenId(null);
      setEditingId(null);
      return;
    }
    setEditingId(null);
    setOpenId(result.id);
    setNote(result.review_note ?? "");
    setActionError("");
    if (scoresById[result.id]?.rows) return;

    setScoresById((current) => ({ ...current, [result.id]: { loading: true } }));
    // students(id, ...) is needed so report card comments can be saved per student
    const { data, error: scoresError } = await supabase
      .from("result_scores")
      .select(
        "id, attendance_score, note_score, test_score, ca_score, exam_score, total, students(id, full_name, registration_number, photo_path)"
      )
      .eq("result_id", result.id);

    if (scoresError) {
      setScoresById((current) => ({ ...current, [result.id]: { error: true } }));
      return;
    }
    const rows = (data ?? []).sort((a, b) =>
      (a.students?.full_name ?? "").localeCompare(b.students?.full_name ?? "")
    );
    const urls = await getStudentPhotoUrls(rows.map((row) => row.students?.photo_path));
    setStudentPhotoUrls((current) => ({ ...current, ...urls }));
    setScoresById((current) => ({ ...current, [result.id]: { rows } }));
  }

  function startEditing(result) {
    const rows = scoresById[result.id]?.rows ?? [];
    setDraftScores(
      Object.fromEntries(
        rows.map((row) => [
          row.id,
          Object.fromEntries(
            SCORE_FIELDS.map(({ key }) => [key, row[key] == null ? "" : String(row[key])])
          ),
        ])
      )
    );
    setEditingId(result.id);
    setActionError("");
  }

  function updateDraftScore(rowId, field, value) {
    setDraftScores((current) => ({
      ...current,
      [rowId]: { ...current[rowId], [field]: value },
    }));
    setActionError("");
  }

  async function saveApprovedScores(result) {
    setActionError("");
    const rows = scoresById[result.id]?.rows ?? [];
    const updates = [];

    for (const row of rows) {
      const draft = draftScores[row.id] ?? {};
      const scores = {};
      for (const { key, label, max } of SCORE_FIELDS) {
        const raw = draft[key] ?? "";
        const value = Number(raw);
        if (raw === "" || !Number.isFinite(value) || value < 0 || value > max) {
          setActionError(`${label} scores must be entered from 0 to ${max} for every listed student.`);
          return;
        }
        scores[key] = Math.round(value * 100) / 100;
      }
      updates.push({ id: row.id, scores });
    }

    setBusy(true);
    try {
      await Promise.all(
        updates.map(async ({ id, scores }) => {
          const { data, error: updateError } = await supabase
            .from("result_scores")
            .update(scores)
            .eq("id", id)
            .eq("result_id", result.id)
            .select("id");
          if (updateError) throw updateError;
          if (!data?.length) throw new Error("A score row was not updated.");
        })
      );
      setEditingId(null);
      setDraftScores({});
      setScoresById((current) => {
        const next = { ...current };
        delete next[result.id];
        return next;
      });
      setOpenId(null);
      setNotice(`Approved results for ${result.classes?.name ?? "the class"} were updated.`);
      loadResults(statusFilter);
    } catch (saveError) {
      console.error("Save approved result edits failed:", saveError);
      setActionError("Could not save all score changes. Refresh the sheet and check the saved scores.");
    }
    setBusy(false);
  }

  async function review(result, status) {
    setActionError("");
    const trimmed = note.trim();
    if (status === "returned" && !trimmed) {
      setActionError("Add a short note so the teacher knows what to fix.");
      return;
    }

    setBusy(true);
    const { data, error: updateError } = await supabase
      .from("results")
      .update({ status, review_note: trimmed || null })
      .eq("id", result.id)
      .eq("status", "pending") // only decide on sheets that are still waiting
      .select("id");
    setBusy(false);

    if (updateError) {
      setActionError("Could not save your decision. Please try again.");
      return;
    }
    if (!data?.length) {
      setActionError("This submission was already reviewed. Refresh the list.");
      return;
    }

    setOpenId(null);
    setNotice(
      `${result.subjects?.name ?? "Result"} for ${result.classes?.name ?? "the class"} was ${
        status === "approved" ? "approved" : "sent back to the teacher"
      }.`
    );
    loadResults(statusFilter);
  }

  const activeTab = STATUS_TABS.find((tab) => tab.value === statusFilter);
  const countText = `${visibleResults.length}${query.trim() ? ` of ${results.length}` : ""} ${activeTab.count}`;

  return (
    <section aria-labelledby="admin-results-title" className="admin-panel admin-results-panel" id="results">
      <div className="admin-panel-heading">
        <div>
          <span className="admin-eyebrow">ACADEMIC MANAGEMENT</span>
          <h2 id="admin-results-title">Result submissions</h2>
        </div>
        <span className="admin-pending-count">{loading ? "Loading…" : countText}</span>
      </div>

      {termSummary?.hasClasses && settings && (
        <div aria-label="Subjects not recorded this term" className="admin-missing-summary" role="region">
          <strong>
            Not recorded this term ({TERM_LABELS[settings.term]}, {settings.session})
          </strong>
          {termSummary.totalMissing === 0 ? (
            <span>Every class has submitted results for all of its subjects.</span>
          ) : (
            <>
              <span>
                {termSummary.totalMissing} subject{termSummary.totalMissing === 1 ? "" : "s"} across{" "}
                {termSummary.incomplete.length} class{termSummary.incomplete.length === 1 ? "" : "es"} have no
                submitted results yet. Select a class to see its submissions.
              </span>
              <div className="admin-missing-chips">
                {termSummary.incomplete.map((item) => (
                  <button
                    className="admin-missing-chip"
                    key={item.classId}
                    onClick={() => {
                      changeTab("all");
                      setQuery(item.name);
                    }}
                    title={`Missing: ${item.missing.join(", ")}`}
                    type="button"
                  >
                    {item.name} · {item.missing.length} of {item.expected} missing
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      <div className="admin-results-search">
        <label className="admin-visually-hidden" htmlFor="admin-results-search">
          Search result submissions
        </label>
        <input
          id="admin-results-search"
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search by class, subject, teacher, term or session"
          type="search"
          value={query}
        />
        {query && (
          <button className="admin-text-link" onClick={() => setQuery("")} type="button">
            Clear
          </button>
        )}
      </div>

      <div aria-label="Filter by status" className="admin-filter-tabs" role="group">
        {STATUS_TABS.map((tab) => (
          <button
            aria-pressed={tab.value === statusFilter}
            key={tab.value}
            onClick={() => changeTab(tab.value)}
            type="button"
          >
            {tab.label}
          </button>
        ))}
      </div>

      {notice && (
        <p className="admin-announcement-notice" role="status">
          {notice}
        </p>
      )}

      {error && (
        <p className="admin-announcement-error" role="alert">
          {error}{" "}
          <button className="admin-text-link" onClick={() => loadResults(statusFilter)} type="button">
            Try again
          </button>
        </p>
      )}
      {loading && <p className="admin-announcement-empty">Loading result submissions…</p>}
      {!loading && !error && results.length === 0 && (
        <p className="admin-announcement-empty">{EMPTY_TEXT[statusFilter]}</p>
      )}
      {!loading && !error && results.length > 0 && visibleResults.length === 0 && (
        <p className="admin-announcement-empty">
          No results match “{query.trim()}”.{" "}
          <button className="admin-text-link" onClick={() => setQuery("")} type="button">
            Clear search
          </button>
        </p>
      )}

      {!loading && !error && visibleResults.length > 0 && (
        <div className="admin-table-scroll">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Class</th>
                <th>Subject</th>
                <th>Term</th>
                <th>Submitted by</th>
                <th>Submitted</th>
                <th>Students</th>
                <th>Not recorded</th>
                <th>Status</th>
                <th>
                  <span className="admin-visually-hidden">Action</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visibleResults.map((result) => {
                const open = openId === result.id;
                const scores = scoresById[result.id];
                const stats = scores?.rows ? summarize(scores.rows) : null;
                const teacher = result.teacher?.full_name || result.teacher?.email || "—";
                const missing = getMissing(progress, result.class_id, result.session, result.term);
                const badge = STATUS_TABS.find((tab) => tab.value === result.status)?.badge ?? result.status;

                return (
                  <Fragment key={result.id}>
                    <tr>
                      <td>
                        <span className="admin-class-pill">{result.classes?.name ?? "—"}</span>
                      </td>
                      <td>
                        <strong>{result.subjects?.name ?? "—"}</strong>
                      </td>
                      <td>
                        {TERM_LABELS[result.term]}, {result.session}
                      </td>
                      <td>{teacher}</td>
                      <td>{formatDate(result.submitted_at)}</td>
                      <td>{result.result_scores?.[0]?.count ?? 0}</td>
                      <td>
                        {missing ? (
                          missing.missing.length === 0 ? (
                            <span className="admin-missing-pill admin-missing-pill-ok">All recorded</span>
                          ) : (
                            <span className="admin-missing-pill" title={`Missing: ${missing.missing.join(", ")}`}>
                              {missing.missing.length} of {missing.expected} missing
                            </span>
                          )
                        ) : (
                          "—"
                        )}
                      </td>
                      <td>
                        <span className="admin-review-status">{badge}</span>
                      </td>
                      <td>
                        <button
                          aria-expanded={open}
                          className="admin-text-link"
                          onClick={() => toggleOpen(result)}
                          type="button"
                        >
                          {open ? "Close" : result.status === "pending" ? "Review" : "View"}
                        </button>
                      </td>
                    </tr>

                    {open && (
                      <tr>
                        <td className="admin-result-detail-cell" colSpan={9}>
                          <div className="admin-result-detail">
                            <h3>
                              {result.subjects?.name} · {result.classes?.name}
                            </h3>
                            <p className="admin-result-summary">
                              {TERM_LABELS[result.term]}, {result.session}
                              {stats &&
                                ` · Average ${stats.average} · Highest ${stats.highest} · Lowest ${stats.lowest}`}
                            </p>
                            {missing && missing.missing.length > 0 && (
                              <p className="admin-result-summary">
                                Not recorded yet for {result.classes?.name} this term: {missing.missing.join(", ")}
                              </p>
                            )}

                            {scores?.loading && <p className="admin-announcement-empty">Loading scores…</p>}
                            {scores?.error && (
                              <p className="admin-announcement-error" role="alert">
                                Could not load the scores for this sheet.
                              </p>
                            )}
                            {scores?.rows && scores.rows.length === 0 && (
                              <p className="admin-announcement-empty">No student scores on this sheet.</p>
                            )}
                            {scores?.rows && scores.rows.length > 0 && (
                              <div className="admin-table-scroll">
                                <table className="admin-table">
                                  <thead>
                                    <tr>
                                      <th>Student</th>
                                      <th>Registration no.</th>
                                      <th>Attendance (10)</th>
                                      <th>Note (10)</th>
                                      <th>Test (20)</th>
                                      <th>Exam (60)</th>
                                      <th>Total</th>
                                      <th>Grade</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {scores.rows.map((row) => {
                                      const editing = editingId === result.id;
                                      const draft = draftScores[row.id];
                                      const editedTotal =
                                        editing && draft && SCORE_FIELDS.every(({ key }) => draft[key] !== "")
                                          ? calculateWeightedTotal({
                                              attendance: Number(draft.attendance_score),
                                              note: Number(draft.note_score),
                                              test: Number(draft.test_score),
                                              exam: Number(draft.exam_score),
                                            })
                                          : row.total;
                                      const grade = gradeFor(editedTotal);
                                      return (
                                        <tr key={row.id}>
                                          <td>
                                            <span className="admin-student-name">
                                              {studentPhotoUrls[row.students?.photo_path] ? (
                                                <img
                                                  alt=""
                                                  className="admin-small-avatar admin-avatar-img"
                                                  src={studentPhotoUrls[row.students?.photo_path]}
                                                />
                                              ) : (
                                                <span className="admin-small-avatar">
                                                  {getInitials(row.students?.full_name)}
                                                </span>
                                              )}
                                              <strong>{row.students?.full_name ?? "—"}</strong>
                                            </span>
                                          </td>
                                          <td>{row.students?.registration_number ?? "—"}</td>
                                          {SCORE_FIELDS.map(({ key, label, max }) => (
                                            <td key={key}>
                                              {editing ? (
                                                <input
                                                  aria-label={`${row.students?.full_name ?? "Student"} ${label} score`}
                                                  className="admin-result-score-input"
                                                  disabled={busy}
                                                  max={max}
                                                  min="0"
                                                  onChange={(event) =>
                                                    updateDraftScore(row.id, key, event.target.value)
                                                  }
                                                  step="any"
                                                  type="number"
                                                  value={draft?.[key] ?? ""}
                                                />
                                              ) : (
                                                show(row[key])
                                              )}
                                            </td>
                                          ))}
                                          <td>{show(editedTotal)}</td>
                                          <td>
                                            <strong
                                              className={`admin-result-grade admin-result-grade-${grade.toLowerCase()}`}
                                            >
                                              {grade}
                                            </strong>
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            )}

                            {/* Report card comments + signatures (principal writes here; teachers use their own page) */}
                            {scores?.rows && scores.rows.length > 0 && (
                              <ReportRemarks
                                classId={result.class_id}
                                classLabel={result.classes?.name}
                                session={result.session}
                                students={scores.rows
                                  .filter((row) => row.students?.id)
                                  .map((row) => ({ id: row.students.id, name: row.students.full_name }))}
                                term={result.term}
                              />
                            )}

                            {result.status === "pending" ? (
                              <div className="admin-announcement-form">
                                <label className="admin-announcement-body">
                                  Note to the teacher <span>(required if sending back)</span>
                                  <textarea
                                    onChange={(event) => setNote(event.target.value)}
                                    placeholder="e.g. Please re-check the exam scores for the last five students."
                                    rows={3}
                                    value={note}
                                  />
                                </label>
                                {actionError && (
                                  <p className="admin-announcement-error" role="alert">
                                    {actionError}
                                  </p>
                                )}
                                <div className="admin-result-actions">
                                  <button
                                    className="admin-publish-button"
                                    disabled={busy}
                                    onClick={() => review(result, "approved")}
                                    type="button"
                                  >
                                    {busy ? "Saving…" : "Approve"}
                                  </button>
                                  <button
                                    className="admin-secondary-button"
                                    disabled={busy}
                                    onClick={() => review(result, "returned")}
                                    type="button"
                                  >
                                    Send back
                                  </button>
                                </div>
                              </div>
                            ) : result.status === "approved" && editingId === result.id ? (
                              <div className="admin-result-edit-actions">
                                {actionError && (
                                  <p className="admin-announcement-error" role="alert">
                                    {actionError}
                                  </p>
                                )}
                                <div className="admin-result-actions">
                                  <button
                                    className="admin-publish-button"
                                    disabled={busy}
                                    onClick={() => saveApprovedScores(result)}
                                    type="button"
                                  >
                                    {busy ? "Saving…" : "Save changes"}
                                  </button>
                                  <button
                                    className="admin-secondary-button"
                                    disabled={busy}
                                    onClick={() => {
                                      setEditingId(null);
                                      setDraftScores({});
                                      setActionError("");
                                    }}
                                    type="button"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <>
                                {result.status === "approved" && scores?.rows?.length > 0 && (
                                  <div className="admin-result-actions">
                                    <button
                                      className="admin-secondary-button"
                                      onClick={() => startEditing(result)}
                                      type="button"
                                    >
                                      Edit approved scores
                                    </button>
                                  </div>
                                )}
                                <p className="admin-result-note">
                                  {result.reviewed_at && `Reviewed ${formatDate(result.reviewed_at)}. `}
                                  {result.review_note && `Note: ${result.review_note}`}
                                </p>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}