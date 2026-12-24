import {
  ATTENDANCE_MAX,
  NOTE_MAX,
  TEST_MAX,
  EXAM_MAX,
  GRADE_KEY,
} from "../../../lib/grading.js";
import SchoolLogo from "../../SchoolLogo.jsx";
import { SCHOOL_NAME } from "../../../lib/school.js";
import "./ReportCard.css";

// A printable report card. It only displays what it is given, so the staff pages
// and (later) the admin pages can both use it.
//
// student:  { name, registrationNumber, className, photoUrl }
// rows:     [{ subject, ca, exam, total, grade, classAverage }]
// summary:  { totalMarks, average, grade, position, classSize } or null
// missingSubjects: ["Physics", ...] subjects with no approved result yet
// promotionDecision: policy-derived term standing, or a pending/review status

function getInitials(name) {
  const parts = (name || "?").trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "?";
}

export function ordinal(n) {
  const rest = n % 100;
  if (rest >= 11 && rest <= 13) return `${n}th`;
  return `${n}${{ 1: "st", 2: "nd", 3: "rd" }[n % 10] ?? "th"}`;
}

export default function ReportCard({
  student,
  termLabel,
  session,
  rows,
  summary,
  missingSubjects = [],
  remarks,
}) {
  const generatedOn = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "long", year: "numeric" }).format(
    new Date()
  );

  return (
    <article aria-label={`Report card for ${student.name}`} className="rc-card">
      <header className="rc-header">
        <SchoolLogo className="rc-logo" />
        <div>
          <h2>{SCHOOL_NAME}</h2>
          <p>Amagunze · Nkanu East · Enugu State</p>
          <p className="rc-title">
            Terminal report · {termLabel}, {session}
          </p>
        </div>
      </header>

      <section className="rc-student">
        <div className="rc-photo">
          {student.photoUrl ? (
            <img alt={`Photo of ${student.name}`} src={student.photoUrl} />
          ) : (
            <span aria-hidden="true">{getInitials(student.name)}</span>
          )}
        </div>
        <dl className="rc-details">
          <div>
            <dt>Student</dt>
            <dd>{student.name}</dd>
          </div>
          <div>
            <dt>Registration no.</dt>
            <dd>{student.registrationNumber || "—"}</dd>
          </div>
          <div>
            <dt>Class</dt>
            <dd>{student.className || "—"}</dd>
          </div>
          {student.department && (
            <div>
              <dt>Department</dt>
              <dd>{student.department}</dd>
            </div>
          )}
          <div>
            <dt>Position in class</dt>
            <dd>{summary?.position ? `${ordinal(summary.position)} of ${summary.classSize}` : "—"}</dd>
          </div>
        </dl>
      </section>

      <table className="rc-table">
        <thead>
          <tr>
            <th scope="col">Subject</th>
            <th scope="col">Attendance / {ATTENDANCE_MAX}</th>
            <th scope="col">Note / {NOTE_MAX}</th>
            <th scope="col">Test / {TEST_MAX}</th>
            <th scope="col">Exam / {EXAM_MAX}</th>
            <th scope="col">Total / 100</th>
            <th scope="col">Grade</th>
            <th scope="col">Class avg.</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.subject}>
              <td>{row.subject}</td>
              <td>{row.attendance ?? "—"}</td>
              <td>{row.note ?? "—"}</td>
              <td>{row.test ?? "—"}</td>
              <td>{row.exam ?? "—"}</td>
              <td>
                <strong>{row.total ?? "—"}</strong>
              </td>
              <td>
                <strong className={`rc-grade rc-grade-${row.grade.toLowerCase()}`}>{row.grade}</strong>
              </td>
              <td>{row.classAverage ?? "—"}</td>
            </tr>
          ))}
        </tbody>
        {summary && (
          <tfoot>
            <tr>
              <td colSpan={4}>Total marks</td>
              <td colSpan={4}>{summary.totalMarks}</td>
            </tr>
            <tr>
              <td colSpan={4}>Average</td>
              <td colSpan={4}>
                {summary.average}% · Grade{" "}
                <strong className={`rc-grade rc-grade-${summary.grade.toLowerCase()}`}>
                  {summary.grade}
                </strong>
              </td>
            </tr>
          </tfoot>
        )}
      </table>

      {missingSubjects.length > 0 && (
        <p className="rc-incomplete">
          Not yet available (awaiting approval or score): {missingSubjects.join(", ")}. Position in class is shown
          once every subject is approved.
        </p>
      )}

      {remarks?.principal_comment && (
        <section aria-label="Principal's comment" className="rc-comments">
          <h3>Principal’s comment</h3>
          <div className="rc-comment">
            <p>{remarks.principal_comment}</p>
          </div>
        </section>
      )}

      {/* Temporarily hidden until term academic standing is ready to display.
      {promotionDecision && (
        <section
          aria-label="Term academic standing"
          className={`rc-standing rc-standing-${promotionDecision.status}`}
        >
          <div className="rc-standing-heading">
            <h3>Term academic standing</h3>
            <strong>{promotionDecision.label}</strong>
          </div>
          {promotionDecision.passed != null && promotionDecision.failed != null && (
            <p className="rc-standing-counts">
              Passed {promotionDecision.passed} · Failed {promotionDecision.failed}
              {promotionDecision.totalSubjects != null ? ` · ${promotionDecision.totalSubjects} subjects` : ""}
              {promotionDecision.passMark != null ? ` · Pass mark ${promotionDecision.passMark}%` : ""}
            </p>
          )}
          <p>{promotionDecision.detail}</p>
        </section>
      )}
      */}

      <footer className="rc-footer">
        <p>Grading: {GRADE_KEY}</p>
        <div className="rc-signatures">
          <div className="rc-signature">
            {remarks?.principal_signature && (
              <img alt="Principal signature" src={remarks.principal_signature} />
            )}
            <span className="rc-signature-rule" />
            <strong>Principal’s Signature</strong>
          </div>
        </div>
        <p className="rc-generated">Generated on {generatedOn}</p>
      </footer>
    </article>
  );
}