import { useCallback, useEffect, useState } from "react";
import { supabase } from "../../../lib/supabase.js";
import {
  checkPhoto,
  getPhotoPreview,
  getStudentPhotoUrls,
  removeStudentPhotos,
  uploadStudentPhoto,
} from "../../../lib/studentPhotos.js";

const EMPTY_FORM = {
  fullName: "",
  registrationNumber: "",
  classId: "",
  department: "",
  guardianPhone: "",
  guardianEmail: "",
};

// "classes(name)" pulls the class name through the class_id relationship
const STUDENT_COLUMNS =
  "id, full_name, registration_number, status, class_id, department, photo_path, created_at, guardian_phone, guardian_email, classes(name)";
const STUDENT_PAGE_SIZE = 500;

const STATUS_OPTIONS = [
  { value: "active", label: "Active" },
  { value: "graduated", label: "Graduated" },
  { value: "withdrawn", label: "Withdrawn" },
];

const DEPARTMENT_OPTIONS = [
  { value: "science", label: "Science" },
  { value: "commercial_art", label: "Commercial Art" },
  { value: "pure_art", label: "Pure Art" },
];

function isDepartmentClass(classId, classes) {
  const name = classes.find((schoolClass) => schoolClass.id === classId)?.name ?? "";
  const key = name.toLowerCase().replace(/[^a-z0-9]/g, "");
  return /^sss?[23]$/.test(key) || /^seniorsecondary(?:school)?[23]$/.test(key);
}

function departmentLabel(value) {
  return DEPARTMENT_OPTIONS.find((option) => option.value === value)?.label ?? "";
}

const dateFormat = new Intl.DateTimeFormat("en-NG", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

function getInitials(name) {
  const parts = (name || "?").trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "?";
}

function statusLabel(value) {
  return STATUS_OPTIONS.find((option) => option.value === value)?.label ?? value ?? "—";
}

async function loadAllStudents() {
  const rows = [];
  let totalCount = 0;

  for (let offset = 0; ; offset += STUDENT_PAGE_SIZE) {
    const { data, error, count } = await supabase
      .from("students")
      .select(STUDENT_COLUMNS, offset === 0 ? { count: "exact" } : undefined)
      .order("created_at", { ascending: false })
      .range(offset, offset + STUDENT_PAGE_SIZE - 1);

    if (error) return { data: null, error, count: null };

    const page = data ?? [];
    if (offset === 0) totalCount = count ?? page.length;
    rows.push(...page);
    if (rows.length >= totalCount || page.length < STUDENT_PAGE_SIZE) break;
  }

  return { data: rows, error: null, count: totalCount };
}

// Small round picture for the table: the photo if there is one, otherwise initials
function Avatar({ name, url }) {
  if (url) return <img alt="" className="admin-small-avatar admin-avatar-img" src={url} />;
  return <span className="admin-small-avatar">{getInitials(name)}</span>;
}

// Photo picker used by both the "Add a student" form and the Edit dialog
function PhotoField({ name, file, currentUrl, canRemove, onPick, onRemove }) {
  const [preview, setPreview] = useState(null);

  useEffect(() => {
    if (!file) return undefined;

    let active = true;
    let url;
    getPhotoPreview(file)
      .then((previewBlob) => {
        if (active) {
          url = URL.createObjectURL(previewBlob);
          setPreview({ file, url, error: false });
        }
      })
      .catch((error) => {
        if (active) {
          console.error("Could not preview student photo:", error);
          setPreview({ file, url: null, error: true });
        }
      });

    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [file]);

  const currentPreview = preview?.file === file ? preview : null;
  const shown = currentPreview?.url || currentUrl;
  const previewError = currentPreview?.error;

  function handleChange(event) {
    const picked = event.target.files?.[0];
    event.target.value = ""; // lets the same file be chosen again later
    if (picked) onPick(picked);
  }

  return (
    <div className="admin-announcement-body admin-photo-field">
      <span className="admin-photo-preview">
        {shown ? <img alt="" src={shown} /> : <span aria-hidden="true">{getInitials(name)}</span>}
      </span>
      <div className="admin-photo-controls">
        <span className="admin-photo-label">
          Student photo <span>(optional)</span>
        </span>
        <div className="admin-photo-buttons">
          <label className="admin-photo-choose">
            {shown ? "Change photo" : "Choose photo"}
            <input
              accept="image/*,.heic,.heif"
              onChange={handleChange}
              type="file"
            />
          </label>
          {(file || canRemove) && (
            <button className="admin-photo-remove" onClick={onRemove} type="button">
              Remove
            </button>
          )}
        </div>
        <small>
          {previewError
            ? "Could not read this photo. Try a different file."
            : "JPG, PNG, WebP or HEIC. It is resized automatically."}
        </small>
      </div>
    </div>
  );
}

export default function StudentsPage() {
  const [students, setStudents] = useState([]);
  const [total, setTotal] = useState(0);
  const [classes, setClasses] = useState([]);
  const [selectedClassId, setSelectedClassId] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [visibleStudentCount, setVisibleStudentCount] = useState(10);
  const [photoUrls, setPhotoUrls] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [form, setForm] = useState(EMPTY_FORM);
  const [photoFile, setPhotoFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");

  const [selectedStudent, setSelectedStudent] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [actionError, setActionError] = useState("");

  const [editing, setEditing] = useState(null);
  const [editForm, setEditForm] = useState(EMPTY_FORM);
  const [editPhotoFile, setEditPhotoFile] = useState(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState("");

  // Fetch temporary links for any photos we don't have a link for yet
  const loadPhotoUrls = useCallback(async (paths) => {
    const urls = await getStudentPhotoUrls(paths);
    if (Object.keys(urls).length > 0) setPhotoUrls((current) => ({ ...current, ...urls }));
  }, []);

  useEffect(() => {
    let active = true;

    Promise.all([
      loadAllStudents(),
      supabase.from("classes").select("id, name").order("sort_order"),
    ]).then(([studentsResult, classesResult]) => {
      if (!active) return;

      if (studentsResult.error) {
        setError("Could not load student records. Check your connection and try again.");
      } else {
        const rows = studentsResult.data ?? [];
        setStudents(rows);
        setTotal(studentsResult.count ?? rows.length);
        loadPhotoUrls(rows.map((row) => row.photo_path));
      }
      if (!classesResult.error) setClasses(classesResult.data ?? []);
      setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [loadPhotoUrls]);

  // Escape closes whichever dialog is open
  useEffect(() => {
    if (!editing && !selectedStudent) return undefined;
    function handleKey(event) {
      if (event.key !== "Escape") return;
      setSelectedStudent(null);
      if (!editSaving) setEditing(null);
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [editing, selectedStudent, editSaving]);

  function updateField(field) {
    return (event) => setForm((current) => ({ ...current, [field]: event.target.value }));
  }

  function updateEditField(field) {
    return (event) => setEditForm((current) => ({ ...current, [field]: event.target.value }));
  }

  function updateClassField(setter) {
    return (event) => {
      const classId = event.target.value;
      setter((current) => ({
        ...current,
        classId,
        department: isDepartmentClass(classId, classes) ? current.department : "",
      }));
    };
  }

  function pickPhoto(file, setFile, setErrorMessage) {
    const problem = checkPhoto(file);
    if (problem) {
      setErrorMessage(problem);
      return;
    }
    setErrorMessage("");
    setFile(file);
  }

  /* ---------- Add ---------- */

  async function handleAdd(event) {
    event.preventDefault();
    setFormError("");
    setNotice("");
    setSaving(true);

    const { data, error: insertError } = await supabase
      .from("students")
      .insert({
        full_name: form.fullName.trim(),
        registration_number: form.registrationNumber.trim(),
        class_id: form.classId || null,
        department: isDepartmentClass(form.classId, classes) ? form.department || null : null,
        guardian_phone: form.guardianPhone.trim() || null,
        guardian_email: form.guardianEmail.trim() || null,
      })
      .select(STUDENT_COLUMNS)
      .single();

    if (insertError) {
      setSaving(false);
      setFormError(
        insertError.code === "23505"
          ? "A student with this registration number already exists."
          : "Could not save the student. Please try again."
      );
      return;
    }

    // The student is saved. Now the photo, which can fail without losing the record.
    let student = data;
    let photoWarning = "";
    if (photoFile) {
      try {
        const path = await uploadStudentPhoto(data.id, photoFile);
        const { data: withPhoto, error: photoError } = await supabase
          .from("students")
          .update({ photo_path: path })
          .eq("id", data.id)
          .select(STUDENT_COLUMNS)
          .single();
        if (photoError) {
          await removeStudentPhotos([path]);
          throw photoError;
        }
        student = withPhoto;
      } catch {
        photoWarning = " The photo could not be uploaded, so use Edit to add it again.";
      }
    }

    setSaving(false);
    setStudents((list) => [student, ...list]);
    setTotal((count) => count + 1);
    loadPhotoUrls([student.photo_path]);
    setNotice(`${student.full_name} has been added.${photoWarning}`);
    setForm(EMPTY_FORM);
    setPhotoFile(null);
  }

  /* ---------- Edit ---------- */

  function openEdit(student) {
    setEditing(student);
    setEditForm({
      fullName: student.full_name ?? "",
      registrationNumber: student.registration_number ?? "",
      classId: student.class_id ?? "",
      department: student.department ?? "",
      guardianPhone: student.guardian_phone ?? "",
      guardianEmail: student.guardian_email ?? "",
      status: student.status ?? "active",
    });
    setEditPhotoFile(null);
    setRemovePhoto(false);
    setEditError("");
  }

  function closeEdit() {
    if (!editSaving) setEditing(null);
  }

  async function handleSaveEdit(event) {
    event.preventDefault();
    setEditError("");
    setEditSaving(true);

    // newPath: undefined = leave the photo alone, null = remove it, string = new photo
    let newPath;
    if (editPhotoFile) {
      try {
        newPath = await uploadStudentPhoto(editing.id, editPhotoFile);
      } catch {
        setEditSaving(false);
        setEditError("Could not upload the photo. Please try again.");
        return;
      }
    } else if (removePhoto) {
      newPath = null;
    }

    const changes = {
      full_name: editForm.fullName.trim(),
      registration_number: editForm.registrationNumber.trim(),
      class_id: editForm.classId || null,
      department: isDepartmentClass(editForm.classId, classes) ? editForm.department || null : null,
      guardian_phone: editForm.guardianPhone.trim() || null,
      guardian_email: editForm.guardianEmail.trim() || null,
      status: editForm.status,
    };
    if (newPath !== undefined) changes.photo_path = newPath;

    const { data, error: updateError } = await supabase
      .from("students")
      .update(changes)
      .eq("id", editing.id)
      .select(STUDENT_COLUMNS)
      .single();

    if (updateError) {
      if (typeof newPath === "string") await removeStudentPhotos([newPath]); // don't leave an orphan file
      setEditSaving(false);
      setEditError(
        updateError.code === "23505"
          ? "Another student already has this registration number."
          : "Could not save the changes. Please try again."
      );
      return;
    }

    if (newPath !== undefined) await removeStudentPhotos([editing.photo_path]); // old photo no longer needed

    setStudents((list) => list.map((item) => (item.id === data.id ? data : item)));
    setSelectedStudent((current) => (current?.id === data.id ? data : current));
    loadPhotoUrls([data.photo_path]);
    setNotice(`${data.full_name}'s record has been updated.`);
    setEditSaving(false);
    setEditing(null);
  }

  /* ---------- Delete ---------- */

  async function handleDelete(student) {
    const name = student.full_name || "this student";
    if (!window.confirm(`Delete ${name}'s record? This cannot be undone.`)) return;

    setActionError("");
    setDeletingId(student.id);
    const { error: deleteError } = await supabase.from("students").delete().eq("id", student.id);
    setDeletingId(null);

    if (deleteError) {
      setActionError(`Could not delete ${name}. The record may be linked to other school data.`);
      return;
    }

    removeStudentPhotos([student.photo_path]);
    setStudents((list) => list.filter((item) => item.id !== student.id));
    setTotal((count) => Math.max(0, count - 1));
    setSelectedStudent((current) => (current?.id === student.id ? null : current));
    setNotice(`${name} has been deleted.`);
  }

  const editingPhotoUrl = editing?.photo_path ? photoUrls[editing.photo_path] : null;
  const normalizedSearch = searchQuery.trim().toLocaleLowerCase();
  const filteredStudents = students.filter((student) => {
    const matchesClass =
      selectedClassId === "all" ||
      (selectedClassId === "unassigned"
        ? !student.class_id
        : student.class_id === selectedClassId);
    const searchableText = [
      student.full_name,
      student.registration_number,
      student.classes?.name,
      departmentLabel(student.department),
      student.guardian_phone,
      student.guardian_email,
    ]
      .filter(Boolean)
      .join(" ")
      .toLocaleLowerCase();

    return matchesClass && (!normalizedSearch || searchableText.includes(normalizedSearch));
  });
  const visibleStudents =
    selectedClassId === "all" ? filteredStudents.slice(0, visibleStudentCount) : filteredStudents;
  const unassignedCount = students.filter((student) => !student.class_id).length;

  return (
    <div className="admin-lower-grid admin-single-page-grid">
      <section aria-labelledby="admin-add-student-title" className="admin-panel" id="add-student">
        <div className="admin-panel-heading">
          <div>
            <span className="admin-eyebrow">NEW ENROLLMENT</span>
            <h2 id="admin-add-student-title">Add a student</h2>
          </div>
        </div>

        <form className="admin-announcement-form" onSubmit={handleAdd}>
          <PhotoField
            file={photoFile}
            name={form.fullName}
            onPick={(file) => pickPhoto(file, setPhotoFile, setFormError)}
            onRemove={() => setPhotoFile(null)}
          />
          <label>
            Full name
            <input
              onChange={updateField("fullName")}
              placeholder="e.g. Chinedu Okafor"
              required
              type="text"
              value={form.fullName}
            />
          </label>
          <label>
            Registration no.
            <input
              onChange={updateField("registrationNumber")}
              placeholder="e.g. HISS/2026/001"
              required
              type="text"
              value={form.registrationNumber}
            />
          </label>
          <label>
            Class
            <select onChange={updateClassField(setForm)} required value={form.classId}>
              <option value="">Select class</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          {isDepartmentClass(form.classId, classes) && (
            <label>
              Department
              <select onChange={updateField("department")} required value={form.department}>
                <option value="">Select department</option>
                {DEPARTMENT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
          )}
          <label>
            Guardian phone <span>(optional)</span>
            <input
              inputMode="tel"
              onChange={updateField("guardianPhone")}
              placeholder="e.g. 08012345678"
              type="tel"
              value={form.guardianPhone}
            />
          </label>
          <label>
            Guardian email <span>(optional)</span>
            <input
              onChange={updateField("guardianEmail")}
              placeholder="parent@email.com"
              type="email"
              value={form.guardianEmail}
            />
          </label>

          {formError && (
            <p className="admin-announcement-error" role="alert">
              {formError}
            </p>
          )}
          {notice && (
            <p className="admin-announcement-notice" role="status">
              {notice}
            </p>
          )}

          <button className="admin-publish-button" disabled={saving} type="submit">
            {saving ? "Saving…" : "Add student"}
          </button>
        </form>
      </section>

      <section aria-labelledby="admin-students-title" className="admin-panel admin-table-panel" id="students">
        <div className="admin-panel-heading">
          <div>
            <span className="admin-eyebrow">ENROLLMENT</span>
            <h2 id="admin-students-title">Student directory</h2>
          </div>
          <span className="admin-subtle-badge">{loading ? "Loading…" : `${total} total`}</span>
        </div>

        <div className="admin-table-scroll admin-student-directory-scroll">
          {error && (
            <p className="admin-announcement-error" role="alert">
              {error}
            </p>
          )}
          {loading && <p className="admin-announcement-empty">Loading students…</p>}
          {!loading && !error && students.length === 0 && (
            <p className="admin-announcement-empty">No students yet. Add your first student above.</p>
          )}
          {!loading && !error && students.length > 0 && (
            <>
              <div className="admin-student-tools">
                <label className="admin-student-search">
                  <span>Search students</span>
                  <input
                    onChange={(event) => {
                      setSearchQuery(event.target.value);
                      setVisibleStudentCount(10);
                    }}
                    placeholder="Search by name, registration no., guardian…"
                    type="search"
                    value={searchQuery}
                  />
                </label>
                <div aria-label="Filter students by class" className="admin-filter-tabs" role="group">
                  <button
                    aria-pressed={selectedClassId === "all"}
                    onClick={() => {
                      setSelectedClassId("all");
                      setVisibleStudentCount(10);
                    }}
                    type="button"
                  >
                    All classes <small>{students.length}</small>
                  </button>
                  {classes.map((schoolClass) => (
                    <button
                      aria-pressed={selectedClassId === schoolClass.id}
                      key={schoolClass.id}
                      onClick={() => {
                        setSelectedClassId(schoolClass.id);
                        setVisibleStudentCount(10);
                      }}
                      type="button"
                    >
                      {schoolClass.name}{" "}
                      <small>{students.filter((student) => student.class_id === schoolClass.id).length}</small>
                    </button>
                  ))}
                  {unassignedCount > 0 && (
                    <button
                      aria-pressed={selectedClassId === "unassigned"}
                      onClick={() => {
                        setSelectedClassId("unassigned");
                        setVisibleStudentCount(10);
                      }}
                      type="button"
                    >
                      Unassigned <small>{unassignedCount}</small>
                    </button>
                  )}
                </div>
              </div>
              {filteredStudents.length === 0 ? (
                <p className="admin-announcement-empty">No students match this class and search.</p>
              ) : (
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Registration no.</th>
                      <th>Class</th>
                      <th>Department</th>
                      <th>Added</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleStudents.map((student) => {
                      const name = student.full_name || "Unnamed student";
                      const className = student.classes?.name;
                      return (
                        <tr key={student.id}>
                          <td>
                            <span className="admin-student-name">
                              <Avatar name={name} url={photoUrls[student.photo_path]} />
                              {name}
                            </span>
                          </td>
                          <td>{student.registration_number}</td>
                          <td>{className ? <span className="admin-class-pill">{className}</span> : "—"}</td>
                          <td>{departmentLabel(student.department) || "—"}</td>
                          <td>{student.created_at ? dateFormat.format(new Date(student.created_at)) : "—"}</td>
                          <td>
                            <div className="admin-student-actions">
                              <button
                                className="admin-student-view"
                                onClick={() => setSelectedStudent(student)}
                                type="button"
                              >
                                View
                              </button>
                              <button
                                className="admin-student-view"
                                onClick={() => openEdit(student)}
                                type="button"
                              >
                                Edit
                              </button>
                              <button
                                className="admin-announcement-delete"
                                disabled={deletingId === student.id}
                                onClick={() => handleDelete(student)}
                                type="button"
                              >
                                {deletingId === student.id ? "Deleting…" : "Delete"}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
              {selectedClassId === "all" && filteredStudents.length > visibleStudents.length && (
                <button
                  className="admin-student-more"
                  onClick={() => setVisibleStudentCount((count) => count + 10)}
                  type="button"
                >
                  View more students
                </button>
              )}
            </>
          )}
        </div>
        {actionError && (
          <p className="admin-announcement-error" role="alert">
            {actionError}
          </p>
        )}
      </section>

      {/* View dialog */}
      {selectedStudent && (
        <div
          className="admin-student-dialog-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSelectedStudent(null);
          }}
        >
          <section
            aria-labelledby="admin-student-dialog-title"
            aria-modal="true"
            className="admin-student-dialog"
            role="dialog"
          >
            <div className="admin-panel-heading">
              <div>
                <span className="admin-eyebrow">STUDENT RECORD</span>
                <h2 id="admin-student-dialog-title">{selectedStudent.full_name || "Unnamed student"}</h2>
              </div>
              <button
                aria-label="Close student details"
                className="admin-student-dialog-close"
                onClick={() => setSelectedStudent(null)}
                type="button"
              >
                ×
              </button>
            </div>

            <span className="admin-student-dialog-photo">
              {photoUrls[selectedStudent.photo_path] ? (
                <img alt={`Photo of ${selectedStudent.full_name}`} src={photoUrls[selectedStudent.photo_path]} />
              ) : (
                <span aria-hidden="true">{getInitials(selectedStudent.full_name)}</span>
              )}
            </span>

            <dl className="admin-profile-details">
              <div><dt>Registration number</dt><dd>{selectedStudent.registration_number || "—"}</dd></div>
              <div><dt>Class</dt><dd>{selectedStudent.classes?.name || "—"}</dd></div>
              <div><dt>Department</dt><dd>{departmentLabel(selectedStudent.department) || "—"}</dd></div>
              <div><dt>Status</dt><dd>{statusLabel(selectedStudent.status)}</dd></div>
              <div><dt>Guardian phone</dt><dd>{selectedStudent.guardian_phone || "—"}</dd></div>
              <div><dt>Guardian email</dt><dd>{selectedStudent.guardian_email || "—"}</dd></div>
              <div>
                <dt>Date added</dt>
                <dd>{selectedStudent.created_at ? dateFormat.format(new Date(selectedStudent.created_at)) : "—"}</dd>
              </div>
            </dl>

            <div className="admin-form-actions">
              <button
                className="admin-publish-button"
                onClick={() => {
                  const student = selectedStudent;
                  setSelectedStudent(null);
                  openEdit(student);
                }}
                type="button"
              >
                Edit record
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Edit dialog */}
      {editing && (
        <div
          className="admin-student-dialog-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeEdit();
          }}
        >
          <section
            aria-labelledby="admin-edit-student-title"
            aria-modal="true"
            className="admin-student-dialog"
            role="dialog"
          >
            <div className="admin-panel-heading">
              <div>
                <span className="admin-eyebrow">EDIT STUDENT</span>
                <h2 id="admin-edit-student-title">{editing.full_name || "Unnamed student"}</h2>
              </div>
              <button
                aria-label="Close edit form"
                className="admin-student-dialog-close"
                onClick={closeEdit}
                type="button"
              >
                ×
              </button>
            </div>

            <form className="admin-announcement-form admin-edit-form" onSubmit={handleSaveEdit}>
              <PhotoField
                canRemove={Boolean(editingPhotoUrl) && !removePhoto}
                currentUrl={removePhoto ? null : editingPhotoUrl}
                file={editPhotoFile}
                name={editForm.fullName}
                onPick={(file) => {
                  pickPhoto(file, setEditPhotoFile, setEditError);
                  setRemovePhoto(false);
                }}
                onRemove={() => (editPhotoFile ? setEditPhotoFile(null) : setRemovePhoto(true))}
              />
              <label>
                Full name
                <input onChange={updateEditField("fullName")} required type="text" value={editForm.fullName} />
              </label>
              <label>
                Registration no.
                <input
                  onChange={updateEditField("registrationNumber")}
                  required
                  type="text"
                  value={editForm.registrationNumber}
                />
              </label>
              <label>
                Class
                <select onChange={updateClassField(setEditForm)} required value={editForm.classId}>
                  <option value="">Select class</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              {isDepartmentClass(editForm.classId, classes) && (
                <label>
                  Department
                  <select
                    onChange={updateEditField("department")}
                    required
                    value={editForm.department}
                  >
                    <option value="">Select department</option>
                    {DEPARTMENT_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                </label>
              )}
              <label>
                Status
                <select onChange={updateEditField("status")} value={editForm.status}>
                  {STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Guardian phone <span>(optional)</span>
                <input
                  inputMode="tel"
                  onChange={updateEditField("guardianPhone")}
                  type="tel"
                  value={editForm.guardianPhone}
                />
              </label>
              <label>
                Guardian email <span>(optional)</span>
                <input onChange={updateEditField("guardianEmail")} type="email" value={editForm.guardianEmail} />
              </label>

              {removePhoto && (
                <p className="admin-photo-hint">The current photo will be removed when you save.</p>
              )}
              {editError && (
                <p className="admin-announcement-error" role="alert">
                  {editError}
                </p>
              )}

              <div className="admin-form-actions">
                <button className="admin-publish-button" disabled={editSaving} type="submit">
                  {editSaving ? "Saving…" : "Save changes"}
                </button>
                <button className="admin-form-cancel" disabled={editSaving} onClick={closeEdit} type="button">
                  Cancel
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}