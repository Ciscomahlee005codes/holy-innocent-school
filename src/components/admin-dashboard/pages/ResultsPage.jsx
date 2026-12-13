import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../../../lib/supabase.js";
import { getStudentPhotoUrls } from "../../../lib/studentPhotos.js";

const STATUS_TABS = [
  { value: "pending", label: "Awaiting review", badge: "Needs review" },
  { value: "approved", label: "Approved", badge: "Approved" },
  { value: "returned", label: "Sent back", badge: "Sent back" },
];

const EMPTY_TEXT = {
  pending: "No results are awaiting review.",
  approved: "No results have been approved yet.",
  returned: "No results have been sent back.",
};

const TERM_LABELS = { first: "First term", second: "Second term", third: "Third term" };

// teacher:profiles!submitted_by picks the right link (results points to profiles twice)
const RESULT_COLUMNS = `
  id, session, term, status, submitted_at, reviewed_at, review_note,
  classes(name),
  subjects(name),
  teacher:profiles!submitted_by(full_name, email),
  result_scores(count)
`;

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

export default function ResultsPage() {
  const [statusFilter, setStatusFilter] = useState("pending");
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [openId, setOpenId] = useState(null);
  const [scoresById, setScoresById] = useState({});
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [studentPhotoUrls, setStudentPhotoUrls] = useState({});

  const requestRef = useRef(0);

  const loadResults = useCallback(async (status) => {
    const requestId = ++requestRef.current;
    setLoading(true);
    setError("");

    const { data, error: queryError } = await supabase
      .from("results")
      .select(RESULT_COLUMNS)
      .eq("status", status)
      .order("submitted_at", { ascending: false });

    if (requestId !== requestRef.current) return; // a newer tab click took over

    if (queryError) {
      setError("Could not load result submissions. Check your connection and try again.");
      setResults([]);
    } else {
      setResults(data ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadResults(statusFilter);
  }, [loadResults, statusFilter]);

  function changeTab(value) {
    setStatusFilter(value);
    setOpenId(null);
    setActionError("");
    setNotice("");
  }

  async function toggleOpen(result) {
    if (openId === result.id) {
      setOpenId(null);
      return;
    }
    setOpenId(result.id);
    setNote(result.review_note ?? "");
    setActionError("");
    if (scoresById[result.id]?.rows) return;

    setScoresById((current) => ({ ...current, [result.id]: { loading: true } }));
    const { data, error: scoresError } = await supabase
      .from("result_scores")
      .select(
        "id, attendance_score, note_score, test_score, ca_score, exam_score, total, students(full_name, registration_number, photo_path)"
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

  return (
    <section aria-labelledby="admin-results-title" className="admin-panel admin-results-panel" id="results">
      <div className="admin-panel-heading">
        <div>
          <span className="admin-eyebrow">ACADEMIC MANAGEMENT</span>
          <h2 id="admin-results-title">Result submissions</h2>
        </div>
        <span className="admin-pending-count">
          {loading ? "Loading…" : `${results.length} ${activeTab.label.toLowerCase()}`}
        </span>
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

      {!loading && !error && results.length > 0 && (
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
                <th>Status</th>
                <th>
                  <span className="admin-visually-hidden">Action</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {results.map((result) => {
                const open = openId === result.id;
                const scores = scoresById[result.id];
                const stats = scores?.rows ? summarize(scores.rows) : null;
                const teacher = result.teacher?.full_name || result.teacher?.email || "—";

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
                        <span className="admin-review-status">{activeTab.badge}</span>
                      </td>
                      <td>
                        <button
                          aria-expanded={open}
                          className="admin-text-link"
                          onClick={() => toggleOpen(result)}
                          type="button"
                        >
                          {open ? "Close" : statusFilter === "pending" ? "Review" : "View"}
                        </button>
                      </td>
                    </tr>

                    {open && (
                      <tr>
                        <td className="admin-result-detail-cell" colSpan={8}>
                          <div className="admin-result-detail">
                            <h3>
                              {result.subjects?.name} · {result.classes?.name}
                            </h3>
                            <p className="admin-result-summary">
                              {TERM_LABELS[result.term]}, {result.session}
                              {stats &&
                                ` · Average ${stats.average} · Highest ${stats.highest} · Lowest ${stats.lowest}`}
                            </p>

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
                                    {scores.rows.map((row) => (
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
                                              <span className="admin-small-avatar">{getInitials(row.students?.full_name)}</span>
                                            )}
                                            <strong>{row.students?.full_name ?? "—"}</strong>
                                          </span>
                                        </td>
                                        <td>{row.students?.registration_number ?? "—"}</td>
                                        <td>{show(row.attendance_score)}</td>
                                        <td>{show(row.note_score)}</td>
                                        <td>{show(row.test_score)}</td>
                                        <td>{show(row.exam_score)}</td>
                                        <td>{show(row.total)}</td>
                                        <td>{gradeFor(row.total)}</td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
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
                            ) : (
                              <p className="admin-result-note">
                                {result.reviewed_at && `Reviewed ${formatDate(result.reviewed_at)}. `}
                                {result.review_note && `Note: ${result.review_note}`}
                              </p>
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