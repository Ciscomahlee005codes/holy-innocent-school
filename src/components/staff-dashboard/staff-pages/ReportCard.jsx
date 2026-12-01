import { CA_MAX, EXAM_MAX, GRADE_KEY } from "../../../lib/grading.js";
import "./ReportCard.css";

// A printable report card. It only displays what it is given, so the staff pages
// and (later) the admin pages can both use it.
//
// student:  { name, registrationNumber, className, photoUrl }
// rows:     [{ subject, ca, exam, total, grade, classAverage }]
// summary:  { totalMarks, average, grade, position, classSize } or null
// missingSubjects: ["Physics", ...] subjects with no approved result yet

const SCHOOL_NAME = "Holy Innocents Secondary School";

function getInitials(name) {
  const parts = (name || "?").trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "?";
}

function Crest() {
  return (
    <svg viewBox="0 0 48 48" width="54" height="54" aria-hidden="true">
      <path d="M24 3 42 10v13c0 11-7.3 18.7-18 22C13.3 41.7 6 34 6 23V10z" fill="#c59a4a" />
      <path d="M24 12v23M15 20h18" stroke="#173c30" strokeWidth="3" strokeLinecap="round" />
      <path d="m18 31 6 4 6-4" fill="none" stroke="#173c30" strokeWidth="2" />
    </svg>
  );
}

export function ordinal(n) {
  const rest = n % 100;
  if (rest >= 11 && rest <= 13) return `${n}th`;
  return `${n}${{ 1: "st", 2: "nd", 3: "rd" }[n % 10] ?? "th"}`;
}

export default function ReportCard({ student, termLabel, session, rows, summary, missingSubjects = [] }) {
  const generatedOn = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "long", year: "numeric" }).format(
    new Date()
  );

  return (
    <article aria-label={`Report card for ${student.name}`} className="rc-card">
      <header className="rc-header">
        <Crest />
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
            <th scope="col">CA / {CA_MAX}</th>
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
              <td>{row.ca ?? "—"}</td>
              <td>{row.exam ?? "—"}</td>
              <td>
                <strong>{row.total ?? "—"}</strong>
              </td>
              <td>
                <strong>{row.grade}</strong>
              </td>
              <td>{row.classAverage ?? "—"}</td>
            </tr>
          ))}
        </tbody>
        {summary && (
          <tfoot>
            <tr>
              <td colSpan={3}>Total marks</td>
              <td colSpan={3}>{summary.totalMarks}</td>
            </tr>
            <tr>
              <td colSpan={3}>Average</td>
              <td colSpan={3}>
                {summary.average}% · Grade {summary.grade}
              </td>
            </tr>
          </tfoot>
        )}
      </table>

      {missingSubjects.length > 0 && (
        <p className="rc-incomplete">
          Not yet available (awaiting approval): {missingSubjects.join(", ")}. Position in class is shown once every
          subject is approved.
        </p>
      )}

      <footer className="rc-footer">
        <p>Grading: {GRADE_KEY}</p>
        <div className="rc-signatures">
          <div>Class teacher</div>
          <div>Principal</div>
        </div>
        <p className="rc-generated">Generated on {generatedOn}</p>
      </footer>
    </article>
  );
}