import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../../../lib/supabase.js";
import {
  ATTENDANCE_MAX,
  NOTE_MAX,
  TEST_MAX,
  EXAM_MAX,
  gradeFor,
} from "../../../lib/grading.js";
import { TERM_LABELS, useSchoolSettings } from "../../../hooks/useSchoolSettings.js";
// ^ if this file sits directly in staff-dashboard/ (not in a pages/ folder), remove one "../" from each path

const SELECTION_KEY = "sd-enter-results-selection"; // same key as EnterResultsPage

const STATUS_INFO = {
  draft: { label: "Draft", className: "sd-status-draft" },
  pending: { label: "Awaiting review", className: "sd-status-pending" },
  approved: { label: "Approved", className: "sd-status-approved" },
  returned: { label: "Sent back", className: "sd-status-returned" },
};

const FILTERS = [
  { value: "all", label: "All" },
  { value: "draft", label: "Drafts" },
  { value: "pending", label: "Awaiting review" },
  { value: "approved", label: "Approved" },
  { value: "returned", label: "Sent back" },
];

const TERM_ORDER = { first: 1, second: 2, third: 3 };

const dateFormat = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short", year: "numeric" });

function formatDate(value) {
  return value ? dateFormat.format(new Date(value)) : "—";
}

function averageOf(scores) {
  const totals = scores.map((score) => score.total).filter((total) => total != null).map(Number);
  if (totals.length === 0) return null;
  return Math.round((totals.reduce((sum, value) => sum + value, 0) / totals.length) * 10) / 10;
}

export default function SubmittedResultsPage({ setPage }) {
  const settings = useSchoolSettings();
  const [sheets, setSheets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [openId, setOpenId] = useState(null);

  // The database only returns sheets for the classes and subjects this teacher teaches
  const loadSheets = useCallback(async () => {
    setLoading(true);
    setError("");

    const { data, error: queryError } = await supabase.from("results").select(`
      id, class_id, subject_id, session, term, status, submitted_at, reviewed_at, review_note,
      classes(name, sort_order),
      subjects(name),
      result_scores(id, attendance_score, note_score, test_score, ca_score, exam_score, total, students(full_name, registration_number))
    `);

    if (queryError) {
      console.error("Submitted results failed:", queryError);
      setError("Could not load your results. Check your connection and try again.");
      setSheets([]);
    } else {
      setSheets(data ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadSheets();
  }, [loadSheets]);

  // Newest term first, then JSS 1 up, then subject name
  const sorted = useMemo(
    () =>
      [...sheets].sort(
        (a, b) =>
          b.session.localeCompare(a.session) ||
          TERM_ORDER[b.term] - TERM_ORDER[a.term] ||
          (a.classes?.sort_order ?? 0) - (b.classes?.sort_order ?? 0) ||
          (a.subjects?.name ?? "").localeCompare(b.subjects?.name ?? "")
      ),
    [sheets]
  );

  const counts = useMemo(() => {
    const result = { all: sheets.length, draft: 0, pending: 0, approved: 0, returned: 0 };
    sheets.forEach((sheet) => {
      result[sheet.status] += 1;
    });
    return result;
  }, [sheets]);

  const visible = filter === "all" ? sorted : sorted.filter((sheet) => sheet.status === filter);

  function openScorebook(sheet) {
    try {
      sessionStorage.setItem(
        SELECTION_KEY,
        JSON.stringify({ classId: sheet.class_id, subjectId: sheet.subject_id })
      );
    } catch {
      /* the page still opens, just without the preselected class */
    }
    setPage("enter-results");
  }

  return (
    <section className="sd-panel sd-page-panel">
      <div className="sd-panel-heading">
        <div>
          <span className="sd-kicker">
            {settings ? `${TERM_LABELS[settings.term]} · ${settings.session}` : "Your result sheets"}
          </span>
          <h3>Submitted Results</h3>
        </div>
        {!loading && !error && (
          <span className="sd-demo-pill">
            {counts.pending} awaiting review
          </span>
        )}
      </div>

      <p className="sd-panel-copy">
        Every result sheet you have started: drafts, sheets waiting for the administrator, approved results and
        any sent back for correction.
      </p>

      {!loading && !error && sheets.length > 0 && (
        <div aria-label="Filter by status" className="sd-filter-tabs" role="group">
          {FILTERS.map((item) => (
            <button
              aria-pressed={filter === item.value}
              key={item.value}
              onClick={() => {
                setFilter(item.value);
                setOpenId(null);
              }}
              type="button"
            >
              {item.label} ({counts[item.value]})
            </button>
          ))}
        </div>
      )}

      {loading && <p className="sd-empty">Loading your results…</p>}

      {error && (
        <p className="sd-empty" role="alert">
          {error}{" "}
          <button className="sd-link-btn" onClick={loadSheets} type="button">
            Try again
          </button>
        </p>
      )}

      {!loading && !error && sheets.length === 0 && (
        <p className="sd-empty">
          You have not saved or submitted any results yet.{" "}
          <button className="sd-link-btn" onClick={() => setPage("enter-results")} type="button">
            Enter results →
          </button>
        </p>
      )}

      {!loading && !error && sheets.length > 0 && visible.length === 0 && (
        <p className="sd-empty">No result sheets with this status.</p>
      )}

      {visible.length > 0 && (
        <div className="sd-table-scroll">
          <table className="sd-table">
            <thead>
              <tr>
                <th>Class</th>
                <th>Subject</th>
                <th>Term</th>
                <th>Students</th>
                <th>Average</th>
                <th>Status</th>
                <th>Submitted</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((sheet) => {
                const info = STATUS_INFO[sheet.status];
                const scores = sheet.result_scores ?? [];
                const average = averageOf(scores);
                const open = openId === sheet.id;
                const isCurrentTerm = settings && sheet.session === settings.session && sheet.term === settings.term;
                const editable = isCurrentTerm && (sheet.status === "draft" || sheet.status === "returned");
                const detailScores = [...scores].sort((a, b) =>
                  (a.students?.full_name ?? "").localeCompare(b.students?.full_name ?? "")
                );

                return (
                  <Fragment key={sheet.id}>
                    <tr>
                      <td>
                        <span className="sd-class-badge">{sheet.classes?.name ?? "—"}</span>
                      </td>
                      <td>
                        <strong>{sheet.subjects?.name ?? "—"}</strong>
                      </td>
                      <td>
                        {TERM_LABELS[sheet.term]}, {sheet.session}
                      </td>
                      <td>{scores.length}</td>
                      <td>{average == null ? "—" : `${average}% · ${gradeFor(average)}`}</td>
                      <td>
                        <span className={`sd-status ${info.className}`}>
                          <i /> {info.label}
                        </span>
                      </td>
                      <td>{formatDate(sheet.submitted_at)}</td>
                      <td>
                        <button
                          aria-expanded={open}
                          className="sd-link-btn"
                          onClick={() => setOpenId(open ? null : sheet.id)}
                          type="button"
                        >
                          {open ? "Close" : "View result →"}
                        </button>
                      </td>
                    </tr>

                    {open && (
                      <tr>
                        <td className="sd-detail-cell" colSpan={8}>
                          <div className="sd-sheet-detail">
                            {sheet.status === "returned" && (
                              <p className="sd-sheet-banner sd-sheet-banner-returned">
                                Sent back by the administrator
                                {sheet.review_note ? `: “${sheet.review_note}”` : "."}
                              </p>
                            )}
                            {sheet.status === "approved" && (
                              <p className="sd-sheet-banner sd-sheet-banner-locked">
                                Approved on {formatDate(sheet.reviewed_at)}.
                              </p>
                            )}
                            {sheet.status === "pending" && (
                              <p className="sd-sheet-banner sd-sheet-banner-locked">
                                Waiting for the administrator to review. Scores are locked.
                              </p>
                            )}

                            {detailScores.length === 0 ? (
                              <p className="sd-empty">No scores have been saved on this sheet yet.</p>
                            ) : (
                              <div className="sd-table-scroll">
                                <table className="sd-table">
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
                                    {detailScores.map((score) => (
                                      <tr key={score.id}>
                                        <td>
                                          <strong>{score.students?.full_name ?? "—"}</strong>
                                        </td>
                                        <td>{score.students?.registration_number ?? "—"}</td>
                                        <td>{score.attendance_score ?? "—"}</td>
                                        <td>{score.note_score ?? "—"}</td>
                                        <td>{score.test_score ?? "—"}</td>
                                        <td>{score.exam_score ?? "—"}</td>
                                        <td>{score.total ?? "—"}</td>
                                        <td>
                                          <span className={`sd-grade sd-grade-${gradeFor(score.total).toLowerCase()}`}>
                                            {gradeFor(score.total)}
                                          </span>
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}

                            {editable && (
                              <div className="sd-sheet-actions">
                                <button className="sd-primary-btn" onClick={() => openScorebook(sheet)} type="button">
                                  {sheet.status === "returned" ? "Fix and resubmit" : "Continue in scorebook"} →
                                </button>
                              </div>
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