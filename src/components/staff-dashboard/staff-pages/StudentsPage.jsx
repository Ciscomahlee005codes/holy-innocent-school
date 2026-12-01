import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "../../../Context/AuthContext.jsx";
import { supabase } from "../../../lib/supabase.js";
import { getStudentPhotoUrls } from "../../../lib/studentPhotos.js";
// ^ if this file sits directly in staff-dashboard/ (not in a pages/ folder), remove one "../" from each path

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

export default function StudentsPage() {
  const { user } = useAuth();
  const userId = user?.id;

  const [assignedClasses, setAssignedClasses] = useState([]); // [{ id, name, sortOrder }]
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState("all");
  const [photoUrls, setPhotoUrls] = useState({});

  const loadStudents = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError("");

    // 1. The classes this teacher is assigned to (Admin > Staff > Edit > Teaching assignments)
    // 2. The students. The database only returns students in those classes.
    const [assignmentResult, studentResult] = await Promise.all([
      supabase
        .from("teacher_assignments")
        .select("class_id, classes(name, sort_order)")
        .eq("teacher_id", userId),
      supabase
        .from("students")
        .select("id, full_name, registration_number, class_id, photo_path")
        .eq("status", "active")
        .order("full_name")
        .limit(1000),
    ]);

    if (assignmentResult.error || studentResult.error) {
      console.error("My Students failed:", assignmentResult.error ?? studentResult.error);
      setError("Could not load your students. Check your connection and try again.");
      setLoading(false);
      return;
    }

    const byId = new Map();
    (assignmentResult.data ?? []).forEach((row) => {
      byId.set(row.class_id, {
        id: row.class_id,
        name: row.classes?.name ?? "Class",
        sortOrder: row.classes?.sort_order ?? 0,
      });
    });

    setAssignedClasses([...byId.values()].sort((a, b) => a.sortOrder - b.sortOrder));
    setStudents(studentResult.data ?? []);
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    loadStudents();
  }, [loadStudents]);

  // Photos
  useEffect(() => {
    const paths = students.map((student) => student.photo_path).filter(Boolean);
    if (paths.length === 0) return undefined;

    let active = true;
    getStudentPhotoUrls(paths).then((urls) => {
      if (active) setPhotoUrls(urls);
    });
    return () => {
      active = false;
    };
  }, [students]);

  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    return students.filter((student) => {
      if (!query) return true;
      return (
        student.full_name.toLowerCase().includes(query) ||
        (student.registration_number ?? "").toLowerCase().includes(query)
      );
    });
  }, [students, search]);

  // One group per assigned class, even a class that has no students yet
  const groups = useMemo(
    () =>
      assignedClasses
        .filter((c) => classFilter === "all" || c.id === classFilter)
        .map((c) => ({ ...c, students: visible.filter((student) => student.class_id === c.id) })),
    [assignedClasses, visible, classFilter]
  );

  const shownCount = groups.reduce((sum, group) => sum + group.students.length, 0);
  const filtering = search.trim() !== "" || classFilter !== "all";
  const noClasses = !loading && !error && assignedClasses.length === 0;

  return (
    <section className="sd-panel sd-page-panel sd-my-students-page">
      <div className="sd-panel-heading">
        <div>
          <span className="sd-kicker">School directory</span>
          <h3>My Students</h3>
        </div>
        <span className="sd-students-count">
          {loading ? "Loading…" : filtering ? `${shownCount} of ${students.length}` : `${students.length} students`}
        </span>
      </div>

      <p className="sd-panel-copy">
        Students in the classes you teach. New students are added by the school administrator.
      </p>

      {loading && <p className="sd-empty">Loading students…</p>}

      {error && (
        <p className="sd-empty" role="alert">
          {error}{" "}
          <button className="sd-link-btn" onClick={loadStudents} type="button">
            Try again
          </button>
        </p>
      )}

      {noClasses && (
        <p className="sd-empty">
          You have not been assigned to any class yet, so there are no students to show. Please ask the
          administrator to assign your classes and subjects.
        </p>
      )}

      {!loading && !error && assignedClasses.length > 0 && students.length > 0 && (
        <div className="sd-students-toolbar">
          <label>
            Search
            <input
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Name or registration number"
              type="search"
              value={search}
            />
          </label>
          <label>
            Class
            <select onChange={(event) => setClassFilter(event.target.value)} value={classFilter}>
              <option value="all">All my classes</option>
              {assignedClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {!loading &&
        !error &&
        groups.map((group) => (
          <div className="sd-class-group" key={group.id}>
            <h4>
              {group.name} <small>{group.students.length} students</small>
            </h4>

            {group.students.length === 0 ? (
              <p className="sd-empty">
                {search.trim()
                  ? `No students in ${group.name} match your search.`
                  : `No students are enrolled in ${group.name} yet.`}
              </p>
            ) : (
              <div className="sd-table-scroll">
                <table aria-label={`${group.name} students`} className="sd-students-table">
                  <thead>
                    <tr>
                      <th scope="col">#</th>
                      <th scope="col">Student</th>
                      <th scope="col">Registration no.</th>
                    </tr>
                  </thead>
                  <tbody>
                    {group.students.map((student, index) => (
                      <tr key={student.id}>
                        <td>{index + 1}</td>
                        <td>
                          <span className="sd-student-cell">
                            <StudentPhoto name={student.full_name} url={photoUrls[student.photo_path]} />
                            {student.full_name}
                          </span>
                        </td>
                        <td>{student.registration_number}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ))}
    </section>
  );
}