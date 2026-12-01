import { getGrade, getScore, getTotal } from "./results";

export function StudentAvatar({ student, name, className = "" }) {
  const displayName = name || student?.name || student?.full_name || "";
  const url = student?.photo_url || student?.photoUrl || student?.photo_path;
  const initials = displayName.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "?";

  return url
    ? <img alt="" className={`sd-avatar ${className}`.trim()} src={url} />
    : <span className={`sd-avatar ${className}`.trim()}>{initials}</span>;
}

function StudentTableGroup({ students }) {
  return (
    <div className="sd-table-scroll">
      <table className="sd-table">
        <thead><tr><th>Student</th><th>Reg No.</th><th>Class</th><th>Parent / guardian phone number</th><th>Status</th></tr></thead>
        <tbody>
          {students.map((student) => (
            <tr key={student.id}>
              <td><span className="sd-student-cell"><StudentAvatar student={student} /><strong>{student.name}</strong></span></td>
              <td>{student.admission}</td><td><span className="sd-class-badge">{student.className}</span></td>
              <td>{student.guardianPhone || "Not provided"}</td><td><span className="sd-status"><i /> Active</span></td>
            </tr>
          ))}
          {!students.length && <tr><td className="sd-table-empty" colSpan="5">No students have been added yet.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

export function StudentTable({ students, classes = [], grouped = false }) {
  if (!grouped) return <StudentTableGroup students={students} />;

  const groupedClasses = [
    ...classes.map((className) => ({
      className,
      students: students.filter((student) => student.className === className),
    })),
    ...[...new Set(students.map((student) => student.className))]
      .filter((className) => !classes.includes(className))
      .map((className) => ({
        className,
        students: students.filter((student) => student.className === className),
      })),
  ];

  if (!groupedClasses.length) {
    return <StudentTableGroup students={students} />;
  }

  return (
    <div className="sd-student-class-groups">
      {groupedClasses.map(({ className, students: classStudents }) => (
        <section className="sd-student-class-group" key={className}>
          <h4 className="sd-student-class-heading">{className}<span>{classStudents.length} students</span></h4>
          <StudentTableGroup students={classStudents} />
        </section>
      ))}
    </div>
  );
}

function Crest() {
  return (
    <svg viewBox="0 0 48 48" width="38" height="38" aria-hidden="true">
      <path d="M24 3 42 10v13c0 11-7.3 18.7-18 22C13.3 41.7 6 34 6 23V10z" fill="#c59a4a" />
      <path d="M24 12v23M15 20h18" stroke="#173c30" strokeWidth="3" strokeLinecap="round" />
      <path d="m18 31 6 4 6-4" fill="none" stroke="#173c30" strokeWidth="2" />
    </svg>
  );
}

export function ResultSheet({ student, subjects, scores }) {
  const total = subjects.reduce((sum, subject) => sum + getTotal(scores, student.id, subject), 0);
  const average = subjects.length ? Math.round(total / subjects.length) : 0;

  return (
    <article className="sd-result-sheet">
      <div className="sd-sheet-heading">
        <Crest />
        <div><p>Holy Innocents Secondary School</p><span>Amagunze · Nkanu East · Enugu State</span></div>
      </div>
      <div className="sd-sheet-title"><h3>Student Report</h3><span>First Term · 2026/2027</span></div>
      <div className="sd-student-meta">
        <div className="sd-student-photo"><span>Student photo</span><StudentAvatar student={student} /></div>
        <div><span>Student name</span><strong>{student.name}</strong></div>
        <div><span>Admission no.</span><strong>{student.admission}</strong></div>
        <div><span>Class</span><strong>{student.className}</strong></div>
      </div>
      <table className="sd-table sd-sheet-table">
        <thead><tr><th>Subject</th><th>CA / 40</th><th>Exam / 60</th><th>Total</th><th>Grade</th></tr></thead>
        <tbody>
          {subjects.map((subject) => {
            const score = getScore(scores, student.id, subject);
            const subjectTotal = getTotal(scores, student.id, subject);
            return <tr key={subject}><td>{subject}</td><td>{score.ca}</td><td>{score.exam}</td><td>{subjectTotal}</td><td><span className="sd-grade">{getGrade(subjectTotal)}</span></td></tr>;
          })}
        </tbody>
      </table>
      <div className="sd-sheet-summary">
        <div><span>Average</span><strong>{average}%</strong></div>
        <div><span>Subjects</span><strong>{subjects.length}</strong></div>
        <div><span>Overall grade</span><strong>{getGrade(average)}</strong></div>
      </div>
      <p className="sd-sheet-note">This is a sample result generated for the staff portal interface preview.</p>
    </article>
  );
}

export function EmptyState({ children }) {
  return <p className="sd-empty">{children}</p>;
}
