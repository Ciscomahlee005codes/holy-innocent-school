import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../../../Context/AuthContext.jsx";
import { supabase } from "../../../lib/supabase.js";
import { getStudentPhotoUrls } from "../../../lib/studentPhotos.js";
import { gradeFor } from "../../../lib/grading.js";
import { getPromotionDecision } from "../../../lib/promotion.js";
import { TERM_LABELS, useSchoolSettings } from "../../../hooks/useSchoolSettings.js";
import { usePromotionPolicy } from "../../../hooks/usePromotionPolicy.js";
import { useTeacherAssignments } from "../../../hooks/useTeacherAssignments.js";
import { SCHOOL_NAME } from "../../../lib/school.js";
import "../StaffDashboard.css";
import ReportCard, { ordinal } from "./ReportCard.jsx";
// ^ if this file sits directly in staff-dashboard/ (not in a pages/ folder), remove one "../" from each path

const TERM_ORDER = { first: 1, second: 2, third: 3 };

const DEPARTMENT_LABELS = { science: "Science", pure_art: "Pure Art", commercial_art: "Commercial Art" };
const SENIOR_DEPARTMENT_SUBJECTS = {
  science: [
    "English Language", "Mathematics", "Igbo", "Civic", "Biology", "Chemistry",
    "Physics", "Agric", "Moral", "Dictation", "Computer",
  ],
  commercialart: [
    "English Language", "Mathematics", "Igbo", "Civic", "Economics", "Marketing",
    "Commerce", "Financial Accounting", "Moral", "Dictation", "Computer",
  ],
  pureart: [
    "English Language", "Mathematics", "Igbo", "Civic", "CRS", "Government",
    "Literature", "Moral", "Dictation", "Computer", "Economics",
  ],
};
const round1 = (value) => Math.round(value * 10) / 10;
const round2 = (value) => Math.round(value * 100) / 100;
const normalizeKey = (value) => String(value ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

function reportSubjectKey(subject) {
  const key = normalizeKey(subject);
  if (key === "english" || key === "englishlanguage") return "englishstudies";
  if (key === "igbo" || key === "igbolanguage") return "asusuigbo";
  if (key === "civic" || key === "civics" || key === "civiceducation" || key === "citizenshipeducation") return "civic";
  if (key.startsWith("crs") || key.includes("christianreligiousstud")) return "crs";
  if (key.startsWith("literaturein")) return "literature";
  if (key === "moral") return "moralinstruction";
  if (key.startsWith("computer") || key === "digitaltechnology") return "computer";
  if (key.startsWith("agricultur") || key === "agric") return "agric";
  return key;
}

const SENIOR_SUBJECT_KEYS = new Set(
  Object.values(SENIOR_DEPARTMENT_SUBJECTS).flat().map((subject) => reportSubjectKey(subject))
);

function isSeniorClassWithDepartments(className) {
  const key = normalizeKey(className);
  return /^ss[23][a-z]*$/.test(key) || /^seniorsecondary(?:school)?[23][a-z]*$/.test(key);
}

function isChristianReligiousStudies(subject) {
  const key = normalizeKey(subject);
  return key.startsWith("crs") || key.includes("christianreligiousstud");
}

function isPureArtOnlySubject(subject) {
  const key = normalizeKey(subject);
  return (
    key.includes("financialaccounting") ||
    key === "government" ||
    key === "literature" ||
    key.startsWith("literaturein")
  );
}

function isScienceExcludedCommercialSubject(subject) {
  const key = normalizeKey(subject);
  return key === "economics" || key === "commerce";
}

// A subject with no department rule is taken by everyone (all junior classes, English, Maths...).
// A subject with rules is only taken by the departments listed for it (Government -> Pure Art only).
function makeOfferedCheck(rules, className) {
  const restricted = new Map();
  rules.forEach(({ subject, department }) => {
    if (!subject) return;
    const subjectKey = normalizeKey(subject);
    if (!restricted.has(subjectKey)) restricted.set(subjectKey, new Set());
    restricted.get(subjectKey).add(normalizeKey(department));
  });
  return (subject, department) => {
    const subjectKey = normalizeKey(subject);
    const departmentKey = normalizeKey(department);
    const departmentSubjects = SENIOR_DEPARTMENT_SUBJECTS[departmentKey];

    if (
      isSeniorClassWithDepartments(className) &&
      departmentSubjects &&
      SENIOR_SUBJECT_KEYS.has(reportSubjectKey(subject))
    ) {
      return departmentSubjects.some((name) => reportSubjectKey(name) === reportSubjectKey(subject));
    }

    if (
      isSeniorClassWithDepartments(className) &&
      isChristianReligiousStudies(subjectKey)
    ) {
      return departmentKey === "pureart";
    }

    if (isSeniorClassWithDepartments(className) && isPureArtOnlySubject(subjectKey)) {
      return departmentKey === "pureart";
    }

    if (
      isSeniorClassWithDepartments(className) &&
      departmentKey === "science" &&
      isScienceExcludedCommercialSubject(subjectKey)
    ) {
      return false;
    }

    const departments = restricted.get(subjectKey);
    return !departments || departments.has(departmentKey);
  };
}

// 08012345678 or +2348012345678 -> 2348012345678 (what WhatsApp links need)
function whatsappNumber(raw) {
  if (!raw) return "";
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("234")) return digits;
  if (digits.startsWith("0")) return `234${digits.slice(1)}`;
  return digits.length === 10 ? `234${digits}` : digits;
}

function buildShareText({ student, className, termLabel, session, report }) {
  const lines = [
    SCHOOL_NAME,
    `${termLabel}, ${session} result`,
    `Student: ${student.full_name}${className ? ` (${className})` : ""}`,
    "",
    ...report.rows.map((row) => `${row.subject}: ${row.total ?? "—"} (${row.grade})`),
  ];
  if (report.summary) {
    lines.push("", `Average: ${report.summary.average}% (Grade ${report.summary.grade})`);
    if (report.summary.position) {
      lines.push(`Position: ${ordinal(report.summary.position)} of ${report.summary.classSize}`);
    }
  }
  if (report.promotionDecision) {
    lines.push("", `Academic standing: ${report.promotionDecision.label}`, report.promotionDecision.detail);
  }
  if (report.missingSubjects.length > 0) {
    lines.push("", `Not yet available: ${report.missingSubjects.join(", ")}`);
  }
  return lines.join("\n");
}

export default function ResultHistoryPage({ setPage, isAdmin = false }) {
  const { user } = useAuth();
  const settings = useSchoolSettings();
  const promotionPolicy = usePromotionPolicy();
  const { assignments, loading: assignmentsLoading, error: assignmentsError, reload } =
    useTeacherAssignments(isAdmin ? undefined : user?.id);

  const [selectedClassId, setSelectedClassId] = useState("");
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [selectedDepartment, setSelectedDepartment] = useState("all");
  const [selectedTermKey, setSelectedTermKey] = useState("");

  const [adminClasses, setAdminClasses] = useState([]);
  const [classListLoading, setClassListLoading] = useState(isAdmin);
  const [classListError, setClassListError] = useState("");
  const [classListRequest, setClassListRequest] = useState(0);
  const [students, setStudents] = useState([]);
  const [terms, setTerms] = useState([]); // [{ key, session, term }] that have approved results
  const [classSubjectNames, setClassSubjectNames] = useState([]); // subject names assigned to the class
  const [departmentRules, setDepartmentRules] = useState([]); // [{ subject, department }]
  const [classLoading, setClassLoading] = useState(false);
  const [classError, setClassError] = useState("");

  const [sheets, setSheets] = useState([]); // approved sheets for the chosen term
  const [sheetsLoading, setSheetsLoading] = useState(false);
  const [sheetsError, setSheetsError] = useState("");
  const [remarksByStudent, setRemarksByStudent] = useState({});
  const [remarksError, setRemarksError] = useState("");
  const [photoUrl, setPhotoUrl] = useState(null);

  /* ---------- Classes available to this viewer ---------- */

  useEffect(() => {
    if (!isAdmin) return undefined;

    let active = true;
    setClassListLoading(true);
    setClassListError("");

    supabase
      .from("classes")
      .select("id, name, sort_order")
      .order("sort_order")
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          console.error("Result history classes failed:", error);
          setClassListError("Could not load classes. Check your connection and try again.");
          setAdminClasses([]);
        } else {
          setAdminClasses(data ?? []);
        }
        setClassListLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isAdmin, classListRequest]);

  const classes = useMemo(() => {
    if (isAdmin) return adminClasses;
    const byId = new Map();
    assignments.forEach((row) => {
      if (row.classes) byId.set(row.class_id, row.classes);
    });
    return [...byId.values()].sort((a, b) => a.sort_order - b.sort_order);
  }, [isAdmin, adminClasses, assignments]);

  const classId = classes.some((c) => c.id === selectedClassId) ? selectedClassId : classes[0]?.id ?? "";
  const selectedClass = classes.find((c) => c.id === classId);

  /* ---------- Students, available terms, the class's subjects and department rules ---------- */

  useEffect(() => {
    if (!classId) return undefined;

    let active = true;
    setClassLoading(true);
    setClassError("");

    Promise.all([
      supabase
        .from("students")
        .select("id, full_name, registration_number, photo_path, guardian_phone, guardian_email, department")
        .eq("class_id", classId)
        .eq("status", "active")
        .order("full_name"),
      supabase.from("results").select("session, term").eq("class_id", classId).eq("status", "approved"),
      supabase.from("class_subjects").select("subjects(name)").eq("class_id", classId),
      supabase.from("department_subjects").select("department, subjects(name)").eq("class_id", classId),
    ]).then(([studentResult, termResult, subjectResult, ruleResult]) => {
      if (!active) return;

      const failed = studentResult.error ?? termResult.error ?? subjectResult.error ?? ruleResult.error;
      if (failed) {
        console.error("Result history failed:", failed);
        setClassError("Could not load this class. Check your connection and try again.");
        setClassLoading(false);
        return;
      }

      const byKey = new Map();
      (termResult.data ?? []).forEach((row) => {
        byKey.set(`${row.session}|${row.term}`, { key: `${row.session}|${row.term}`, session: row.session, term: row.term });
      });
      const termList = [...byKey.values()].sort(
        (a, b) => b.session.localeCompare(a.session) || TERM_ORDER[b.term] - TERM_ORDER[a.term]
      );

      setStudents(studentResult.data ?? []);
      setTerms(termList);
      setClassSubjectNames((subjectResult.data ?? []).map((row) => row.subjects?.name).filter(Boolean));
      setDepartmentRules(
        (ruleResult.data ?? [])
          .map((row) => ({ subject: row.subjects?.name, department: row.department }))
          .filter((rule) => rule.subject)
      );
      setClassLoading(false);
    });

    return () => {
      active = false;
    };
  }, [classId]);

  const currentKey = settings ? `${settings.session}|${settings.term}` : "";
  const defaultTermKey = terms.some((t) => t.key === currentKey) ? currentKey : terms[0]?.key ?? "";
  const termKey = terms.some((t) => t.key === selectedTermKey) ? selectedTermKey : defaultTermKey;
  const selectedTerm = terms.find((t) => t.key === termKey);
  const termLabel = selectedTerm ? TERM_LABELS[selectedTerm.term] : "";

  const departmentStudents =
    selectedDepartment === "all"
      ? students
      : students.filter((student) => student.department === selectedDepartment);
  const studentId = departmentStudents.some((s) => s.id === selectedStudentId)
    ? selectedStudentId
    : departmentStudents[0]?.id ?? "";
  const selectedStudent = departmentStudents.find((s) => s.id === studentId);
  const selectedRemarks = remarksByStudent[studentId] ?? null;

  /* ---------- Approved sheets (all subjects) for the chosen term ---------- */

  useEffect(() => {
    if (!classId || !selectedTerm) {
      setSheets([]);
      return undefined;
    }

    let active = true;
    setSheetsLoading(true);
    setSheetsError("");
    setRemarksError("");

    Promise.all([
      supabase
        .from("results")
        .select(
          "id, subjects(name), result_scores(student_id, attendance_score, note_score, test_score, ca_score, exam_score, total)"
        )
        .eq("class_id", classId)
        .eq("session", selectedTerm.session)
        .eq("term", selectedTerm.term)
        .eq("status", "approved"),
      supabase
        .from("report_remarks")
        .select(
          "student_id, teacher_comment, teacher_signature, teacher_name, principal_comment, principal_signature, principal_name"
        )
        .eq("class_id", classId)
        .eq("session", selectedTerm.session)
        .eq("term", selectedTerm.term),
    ]).then(([resultsResult, remarksResult]) => {
        if (!active) return;
        if (resultsResult.error) {
          console.error("Result history sheets failed:", resultsResult.error);
          setSheetsError("Could not load the results. Check your connection and try again.");
          setSheets([]);
        } else {
          setSheets(resultsResult.data ?? []);
        }
        if (remarksResult.error) {
          console.error("Result history remarks failed:", remarksResult.error);
          setRemarksError("Report card comments and signatures could not be loaded.");
          setRemarksByStudent({});
        } else {
          setRemarksByStudent(
            Object.fromEntries((remarksResult.data ?? []).map((row) => [row.student_id, row]))
          );
        }
        setSheetsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [classId, selectedTerm]);

  // Photo of the chosen student
  const photoPath = selectedStudent?.photo_path;
  useEffect(() => {
    if (!photoPath) {
      setPhotoUrl(null);
      return undefined;
    }
    let active = true;
    getStudentPhotoUrls([photoPath]).then((urls) => {
      if (active) setPhotoUrl(urls[photoPath] ?? null);
    });
    return () => {
      active = false;
    };
  }, [photoPath]);

  /* ---------- Build the report card ---------- */

  const report = useMemo(() => {
    if (!studentId) return null;

    const isOffered = makeOfferedCheck(departmentRules, selectedClass?.name);
    const departmentOf = new Map(students.map((s) => [s.id, s.department ?? null]));
    const myDepartment = departmentOf.get(studentId) ?? null;

    const subjectsByKey = new Map();
    [...classSubjectNames, ...departmentRules.map((rule) => rule.subject), ...sheets.map((sheet) => sheet.subjects?.name)]
      .filter(Boolean)
      .forEach((name) => subjectsByKey.set(reportSubjectKey(name), name));

    function expectedForDepartment(department) {
      const expectedByKey = new Map(
        [...subjectsByKey].filter(([, name]) => isOffered(name, department))
      );
      const courseSubjects = SENIOR_DEPARTMENT_SUBJECTS[normalizeKey(department)];
      if (isSeniorClassWithDepartments(selectedClass?.name) && courseSubjects) {
        courseSubjects.forEach((name) => {
          const key = reportSubjectKey(name);
          if (!expectedByKey.has(key)) expectedByKey.set(key, name);
        });
      }
      return [...expectedByKey.values()];
    }

    const expectedSubjects = expectedForDepartment(myDepartment);
    const subjectSheets = new Map(
      sheets.map((sheet) => [reportSubjectKey(sheet.subjects?.name), sheet])
    );

    // Missing result rows and sheets count as zero for each student's offered subjects.
    const averages = new Map();
    students.forEach((student) => {
      const expected = expectedForDepartment(student.department ?? null);
      const sum = expected.reduce((total, subject) => {
        const score = subjectSheets
          .get(reportSubjectKey(subject))
          ?.result_scores?.find((row) => row.student_id === student.id);
        return total + Number(score?.total ?? 0);
      }, 0);
      if (expected.length) averages.set(student.id, { sum, count: expected.length });
    });

    const rows = expectedSubjects
      .map((subject) => {
        const sheet = subjectSheets.get(reportSubjectKey(subject));
        const own = sheet?.result_scores?.find((score) => score.student_id === studentId);
        const totals = students
          .filter((student) => isOffered(subject, student.department ?? null))
          .map((student) => {
            const score = sheet?.result_scores?.find((row) => row.student_id === student.id);
            return Number(score?.total ?? 0);
          });
        const total = Number(own?.total ?? 0);
        return {
          subject: sheet?.subjects?.name ?? subject,
          attendance: own?.attendance_score ?? 0,
          note: own?.note_score ?? 0,
          test: own?.test_score ?? 0,
          exam: own?.exam_score ?? 0,
          total,
          grade: gradeFor(total),
          classAverage: totals.length ? round1(totals.reduce((a, b) => a + b, 0) / totals.length) : 0,
        };
      })
      .sort((a, b) => a.subject.localeCompare(b.subject));

    const missingSubjects = [];
    const complete = true;

    let summary = null;
    const mine = averages.get(studentId);
    if (mine) {
      const myAverage = mine.sum / mine.count;
      summary = {
        totalMarks: round2(mine.sum),
        average: round1(myAverage),
        grade: gradeFor(round1(myAverage)),
        position: 1 + [...averages.values()].filter((e) => e.sum / e.count > myAverage).length,
        classSize: averages.size,
      };
    }

    return { rows, summary, missingSubjects, complete, expectedCount: expectedSubjects.length };
  }, [sheets, studentId, students, classSubjectNames, departmentRules, selectedClass?.name]);

  const promotionDecision = useMemo(() => {
    if (!report) return null;
    return getPromotionDecision({
      className: selectedClass?.name,
      rows: report.rows,
      missingSubjects: report.missingSubjects,
      expectedSubjectCount: report.expectedCount,
      policy: promotionPolicy.policy,
      policyError: promotionPolicy.error,
    });
  }, [report, selectedClass?.name, promotionPolicy.policy, promotionPolicy.error]);

  /* ---------- Share ---------- */

  function share(kind) {
    if (!report || !selectedStudent) return;
    if (
      !report.complete &&
      !window.confirm(
        `This report is incomplete (${report.missingSubjects.length} subject(s) not yet approved). Share it anyway?`
      )
    ) {
      return;
    }

    const text = buildShareText({
      student: selectedStudent,
      className: selectedClass?.name,
      termLabel,
      session: selectedTerm.session,
      report: { ...report, promotionDecision },
    });

    if (kind === "email") {
      const subject = `${selectedStudent.full_name}: ${termLabel}, ${selectedTerm.session} result`;
      window.location.href = `mailto:${selectedStudent.guardian_email ?? ""}?subject=${encodeURIComponent(
        subject
      )}&body=${encodeURIComponent(text)}`;
    } else {
      const number = whatsappNumber(selectedStudent.guardian_phone);
      window.open(`https://wa.me/${number}?text=${encodeURIComponent(text)}`, "_blank", "noopener");
    }
  }

  /* ---------- Page ---------- */

  if (!isAdmin && !assignmentsLoading && !assignmentsError && assignments.length === 0) {
    return (
      <section className="sd-panel sd-page-panel">
        <h3>No classes assigned yet</h3>
        <p className="sd-empty">
          Report cards appear here for the classes you teach. Please ask the administrator to assign your classes and
          subjects.
        </p>
        <button className="sd-primary-btn" onClick={() => setPage("classes-subjects")} type="button">
          My classes &amp; subjects
        </button>
      </section>
    );
  }

  const busy = (!isAdmin && assignmentsLoading) || classListLoading || classLoading || sheetsLoading;
  const shareNote = selectedStudent
    ? `Sharing opens your email app or WhatsApp with the result already written out. Email: ${
        selectedStudent.guardian_email || "no guardian email saved, so you choose the recipient"
      }. WhatsApp: ${
        selectedStudent.guardian_phone || "no guardian phone saved, so you choose the contact"
      }. Nothing is sent automatically.`
    : "";

  let cardArea;
  if (assignmentsError || classListError || classError || sheetsError) {
    cardArea = (
      <section className="sd-panel sd-page-panel">
        <p className="sd-empty" role="alert">
          {assignmentsError || classListError || classError || sheetsError}{" "}
          <button
            className="sd-link-btn"
            onClick={
              classListError
                ? () => setClassListRequest((request) => request + 1)
                : assignmentsError
                  ? reload
                  : () => window.location.reload()
            }
            type="button"
          >
            Try again
          </button>
        </p>
      </section>
    );
  } else if (busy) {
    cardArea = (
      <section className="sd-panel sd-page-panel">
        <p className="sd-empty">Loading report card…</p>
      </section>
    );
  } else if (students.length === 0) {
    cardArea = (
      <section className="sd-panel sd-page-panel">
        <p className="sd-empty">
          {classes.length === 0
            ? "No classes have been added yet."
            : `No students are enrolled in ${selectedClass?.name ?? "this class"} yet.`}
        </p>
      </section>
    );
  } else if (departmentStudents.length === 0) {
    cardArea = (
      <section className="sd-panel sd-page-panel">
        <p className="sd-empty">No students are assigned to this department yet.</p>
      </section>
    );
  } else if (terms.length === 0 || !report) {
    cardArea = (
      <section className="sd-panel sd-page-panel">
        <h3>No approved results yet</h3>
        <p className="sd-empty">
          Report cards appear here once the administrator approves result sheets for {selectedClass?.name ?? "this class"}.
        </p>
      </section>
    );
  } else {
    cardArea = (
      <>
        <ReportCard
          missingSubjects={report.missingSubjects}
          remarks={selectedRemarks}
          promotionDecision={promotionDecision}
          rows={report.rows}
          session={selectedTerm.session}
          student={{
            name: selectedStudent.full_name,
            registrationNumber: selectedStudent.registration_number,
            className: selectedClass?.name,
            department: DEPARTMENT_LABELS[selectedStudent.department] ?? null,
            photoUrl,
          }}
          summary={report.summary}
          termLabel={termLabel}
        />
        {remarksError && <p className="sd-sheet-message sd-sheet-message-error" role="alert">{remarksError}</p>}
      </>
    );
  }

  return (
    <div className="sd-results-layout">
      <section className="sd-panel sd-result-controls">
        <div>
          <span className="sd-kicker">Report cards</span>
          <h3>Result history</h3>
        </div>
        <label>
          Class
          <select
            onChange={(event) => {
              setSelectedClassId(event.target.value);
              setSelectedDepartment("all");
            }}
            value={classId}
          >
            {classes.length === 0 && <option value="">No classes available</option>}
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        {isSeniorClassWithDepartments(selectedClass?.name) && (
          <label>
            Department
            <select
              onChange={(event) => setSelectedDepartment(event.target.value)}
              value={selectedDepartment}
            >
              <option value="all">All departments</option>
              {Object.entries(DEPARTMENT_LABELS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
        )}
        <label>
          Select student
          <select
            disabled={students.length === 0}
            onChange={(event) => setSelectedStudentId(event.target.value)}
            value={studentId}
          >
            {departmentStudents.map((student) => (
              <option key={student.id} value={student.id}>
                {student.full_name}
                {student.department ? ` · ${DEPARTMENT_LABELS[student.department]}` : ""}
              </option>
            ))}
          </select>
        </label>
        <label>
          Term
          <select
            disabled={terms.length === 0}
            onChange={(event) => setSelectedTermKey(event.target.value)}
            value={termKey}
          >
            {terms.map((t) => (
              <option key={t.key} value={t.key}>
                {TERM_LABELS[t.term]} · {t.session}
              </option>
            ))}
            {terms.length === 0 && <option value="">No approved results yet</option>}
          </select>
        </label>
        <p>Report card built from the results the administrator has approved.</p>
        <div className="sd-share-actions">
          <button className="sd-primary-btn" disabled={!report} onClick={() => window.print()} type="button">
            Print result <span>⌑</span>
          </button>
          {!isAdmin && (
            <>
              <button className="sd-secondary-btn" disabled={!report} onClick={() => share("email")} type="button">
                Share by email
              </button>
              <button className="sd-secondary-btn" disabled={!report} onClick={() => share("whatsapp")} type="button">
                Share on WhatsApp
              </button>
            </>
          )}
        </div>
        {!isAdmin && shareNote && <p className="sd-share-note">{shareNote}</p>}
      </section>
      {cardArea}
    </div>
  );
}