import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../../../lib/supabase.js";

const STATUS_OPTIONS = [
  { value: "active", label: "Active" },
  { value: "on_leave", label: "On leave" },
  { value: "inactive", label: "Inactive" },
  { value: "invited", label: "Invited" },
];

const STATUS_CLASS = {
  active: "admin-present",
  on_leave: "admin-away",
  inactive: "admin-inactive",
  invited: "admin-pending",
};

const EMPTY_FORM = { fullName: "", email: "", subjectIds: [], customSubject: "", classIds: [] };

const dateFormat = new Intl.DateTimeFormat("en-NG", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

function getInitials(name, email) {
  const parts = (name || email || "?").trim().split(/\s+/);
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1][0] : "";
  return (first + last).toUpperCase() || "?";
}

function statusLabel(value) {
  return STATUS_OPTIONS.find((option) => option.value === value)?.label ?? value ?? "—";
}

// supabase.functions.invoke hides our message inside error.context on non-2xx replies
async function readFunctionError(error, data, fallback) {
  if (data?.error) return data.error;
  try {
    const body = await error.context.json();
    if (body?.error) return body.error;
  } catch {
    /* fall through */
  }
  return fallback;
}

export default function StaffPage() {
  const [staff, setStaff] = useState([]);
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [subjectsError, setSubjectsError] = useState("");
  const [assignments, setAssignments] = useState([]); // rows from teacher_assignments
  const [classSubjects, setClassSubjects] = useState([]); // which subjects each class takes
  const [assignmentsLoaded, setAssignmentsLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [listNotice, setListNotice] = useState("");

  const [form, setForm] = useState(EMPTY_FORM);
  const [inviting, setInviting] = useState(false);
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");

  const [viewing, setViewing] = useState(null);
  const [editing, setEditing] = useState(null);
  const [editForm, setEditForm] = useState({ fullName: "", subject: "", status: "active" });
  const [editSelected, setEditSelected] = useState([]); // "classId:subjectId" keys
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState("");
  const [deletingId, setDeletingId] = useState(null);

  const loadStaff = useCallback(async () => {
    setLoadError("");
    const [staffResult, classesResult, subjectsResult, assignmentResult, classSubjectResult] = await Promise.all([
      supabase
        .from("profiles")
        .select("*")
        .eq("role", "teacher")
        .order("created_at", { ascending: false }),
      supabase.from("classes").select("id, name").order("sort_order"),
      supabase.from("subjects").select("id, name").order("name"),
      supabase.from("teacher_assignments").select("id, teacher_id, class_id, subject_id, subjects(name)"),
      supabase.from("class_subjects").select("class_id, subjects(id, name)"),
    ]);

    if (staffResult.error) {
      setLoadError("Could not load staff. Check your connection and try again.");
    } else {
      setStaff(staffResult.data ?? []);
    }
    if (!classesResult.error) setClasses(classesResult.data ?? []);
    if (subjectsResult.error) {
      setSubjects([]);
      setSubjectsError("Could not load subjects. Check your connection and try again.");
    } else {
      setSubjects(subjectsResult.data ?? []);
      setSubjectsError("");
    }

    // If teacher-assignments.sql has not been run yet, the page still works without this part
    if (!assignmentResult.error && !classSubjectResult.error) {
      setAssignments(assignmentResult.data ?? []);
      setClassSubjects(classSubjectResult.data ?? []);
      setAssignmentsLoaded(true);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadStaff();
  }, [loadStaff]);

  // Escape closes whichever dialog is open
  useEffect(() => {
    if (!viewing && !editing) return undefined;
    function handleKey(event) {
      if (event.key !== "Escape") return;
      setViewing(null);
      if (!editSaving) setEditing(null);
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [viewing, editing, editSaving]);

  // teacher id -> their assignment rows
  const assignmentsByTeacher = useMemo(() => {
    const map = new Map();
    assignments.forEach((row) => {
      map.set(row.teacher_id, [...(map.get(row.teacher_id) ?? []), row]);
    });
    return map;
  }, [assignments]);

  // class id -> the subjects that class takes
  const subjectsByClass = useMemo(() => {
    const map = new Map();
    classSubjects.forEach((row) => {
      if (!row.subjects) return;
      map.set(row.class_id, [...(map.get(row.class_id) ?? []), row.subjects]);
    });
    map.forEach((list, key) => map.set(key, [...list].sort((a, b) => a.name.localeCompare(b.name))));
    return map;
  }, [classSubjects]);

  // [{ className, subjects: [...] }] in school order, for one teacher
  function assignmentSummary(teacherId) {
    const rows = assignmentsByTeacher.get(teacherId) ?? [];
    return classes
      .map((c) => ({
        id: c.id,
        className: c.name,
        subjects: rows
          .filter((row) => row.class_id === c.id)
          .map((row) => row.subjects?.name)
          .filter(Boolean)
          .sort((a, b) => a.localeCompare(b)),
      }))
      .filter((entry) => entry.subjects.length > 0);
  }

  /* ---------- Invite ---------- */

  function updateField(field) {
    return (event) => setForm((current) => ({ ...current, [field]: event.target.value }));
  }

  function toggleClass(classId) {
    setForm((current) => ({
      ...current,
      classIds: current.classIds.includes(classId)
        ? current.classIds.filter((id) => id !== classId)
        : [...current.classIds, classId],
    }));
  }

  function toggleSubject(subjectId) {
    setForm((current) => ({
      ...current,
      subjectIds: current.subjectIds.includes(subjectId)
        ? current.subjectIds.filter((id) => id !== subjectId)
        : [...current.subjectIds, subjectId],
    }));
  }

  async function handleInvite(event) {
    event.preventDefault();
    setFormError("");
    setNotice("");
    setInviting(true);

    const email = form.email.trim();
    const selectedSubjects = subjects
      .filter((item) => form.subjectIds.includes(item.id))
      .map((item) => item.name);
    const customSubject = form.customSubject.trim();
    if (customSubject) selectedSubjects.push(customSubject);

    const { data, error } = await supabase.functions.invoke("smooth-endpoint", {
      body: {
        email,
        full_name: form.fullName.trim(),
        subject: selectedSubjects.join(", "),
        class_ids: form.classIds,
        redirect_to: `${window.location.origin}/set-password`,
      },
    });

    setInviting(false);

    if (error || data?.error) {
      setFormError(await readFunctionError(error, data, "Could not send the invitation. Please try again."));
      return;
    }

    setNotice(`Invitation sent to ${email}. They will appear below as Invited.`);
    setForm(EMPTY_FORM);
    loadStaff();
  }

  /* ---------- Status (quick change in the list) ---------- */

  async function changeStatus(id, status) {
    setActionError("");
    const previous = staff;
    setStaff((list) => list.map((m) => (m.id === id ? { ...m, status } : m)));

    const { error } = await supabase.from("profiles").update({ status }).eq("id", id);
    if (error) {
      setStaff(previous);
      setActionError("Could not update that status. Please try again.");
    }
  }

  /* ---------- Edit ---------- */

  function openEdit(member) {
    setViewing(null);
    setEditing(member);
    setEditForm({
      fullName: member.full_name ?? "",
      subject: member.subject ?? "",
      status: member.status ?? "active",
    });
    setEditSelected(
      (assignmentsByTeacher.get(member.id) ?? []).map((row) => `${row.class_id}:${row.subject_id}`)
    );
    setEditError("");
  }

  function closeEdit() {
    if (!editSaving) setEditing(null);
  }

  function toggleAssignment(key) {
    setEditSelected((current) =>
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key]
    );
  }

  async function handleSaveEdit(event) {
    event.preventDefault();
    setEditError("");
    setEditSaving(true);

    // Only touch the profile if a detail actually changed
    const details = {
      full_name: editForm.fullName.trim(),
      subject: editForm.subject.trim() || null,
      status: editForm.status,
    };
    const detailsChanged =
      details.full_name !== (editing.full_name ?? "") ||
      details.subject !== (editing.subject ?? null) ||
      details.status !== editing.status;

    if (detailsChanged) {
      const { error: updateError } = await supabase.from("profiles").update(details).eq("id", editing.id);
      if (updateError) {
        console.error("Staff update failed:", updateError);
        setEditSaving(false);
        setEditError(`Could not save the details (${updateError.message}). Please try again.`);
        return;
      }
    }

    // Teaching assignments: remove the ones that were unticked, add the new ones
    let assignmentFailed = false;
    if (assignmentsLoaded) {
      const current = assignmentsByTeacher.get(editing.id) ?? [];
      const currentKeys = new Set(current.map((row) => `${row.class_id}:${row.subject_id}`));
      const wanted = new Set(editSelected);

      const removeIds = current
        .filter((row) => !wanted.has(`${row.class_id}:${row.subject_id}`))
        .map((row) => row.id);
      const toAdd = [...wanted]
        .filter((key) => !currentKeys.has(key))
        .map((key) => {
          const [class_id, subject_id] = key.split(":");
          return { teacher_id: editing.id, class_id, subject_id };
        });

      if (removeIds.length > 0) {
        const { error } = await supabase.from("teacher_assignments").delete().in("id", removeIds);
        if (error) assignmentFailed = true;
      }
      if (!assignmentFailed && toAdd.length > 0) {
        const { error } = await supabase.from("teacher_assignments").insert(toAdd);
        if (error) assignmentFailed = true;
      }
    }

    await loadStaff();
    setEditSaving(false);

    if (assignmentFailed) {
      setEditError("The details were saved, but the teaching assignments could not be updated. Please try again.");
      return;
    }
    setListNotice(`${editForm.fullName.trim() || "The staff member"} has been updated.`);
    setEditing(null);
  }

  /* ---------- Delete ---------- */

  async function handleDelete(member) {
    const name = member.full_name || member.email;
    const confirmed = window.confirm(
      `Delete ${name}'s account?\n\nThey will no longer be able to sign in and this cannot be undone. ` +
        `Result sheets they submitted will stay, but will no longer show their name.\n\n` +
        `To keep their history, set them to Inactive instead.`
    );
    if (!confirmed) return;

    setActionError("");
    setListNotice("");
    setDeletingId(member.id);
    const { data, error } = await supabase.functions.invoke("smooth-endpoint", {
      body: { action: "delete", user_id: member.id },
    });
    setDeletingId(null);

    if (error || data?.error) {
      setActionError(await readFunctionError(error, data, "Could not delete this staff member. Please try again."));
      return;
    }

    setStaff((list) => list.filter((item) => item.id !== member.id));
    setAssignments((list) => list.filter((row) => row.teacher_id !== member.id));
    setViewing((current) => (current?.id === member.id ? null : current));
    setListNotice(`${name} has been deleted.`);
  }

  const viewingSummary = viewing ? assignmentSummary(viewing.id) : [];

  return (
    <div className="admin-lower-grid admin-single-page-grid">
      <section aria-labelledby="admin-invite-title" className="admin-panel" id="invite">
        <div className="admin-panel-heading">
          <div>
            <span className="admin-eyebrow">INVITE STAFF</span>
            <h2 id="admin-invite-title">Add a teacher</h2>
          </div>
        </div>
        <p className="admin-announcements-intro">
          They receive an email with a link to set their own password. You never see or share it.
        </p>

        <form className="admin-announcement-form" onSubmit={handleInvite}>
          <label>
            Full name
            <input
              onChange={updateField("fullName")}
              placeholder="e.g. Ifeoma Nwankwo"
              required
              type="text"
              value={form.fullName}
            />
          </label>
          <label>
            Email address
            <input
              autoComplete="off"
              onChange={updateField("email")}
              placeholder="teacher@email.com"
              required
              type="email"
              value={form.email}
            />
          </label>
          <details className="admin-subject-picker">
            <summary>
              Subjects <span>(optional, choose multiple)</span>
              <small>
                {form.subjectIds.length > 0
                  ? `${form.subjectIds.length} selected`
                  : "Select subjects"}
              </small>
            </summary>
            <div aria-label="Subjects to teach" className="admin-subject-options" role="group">
              {subjects.map((item) => (
                <label className="admin-check" key={item.id}>
                  <input
                    checked={form.subjectIds.includes(item.id)}
                    onChange={() => toggleSubject(item.id)}
                    type="checkbox"
                  />
                  {item.name}
                </label>
              ))}
              {subjects.length === 0 && (
                <p className="admin-announcement-empty">
                  {subjectsError ? "Subjects are unavailable." : "No subjects available yet."}
                </p>
              )}
            </div>
          </details>
          <label>
            Subject not listed? <span>(optional)</span>
            <input
              onChange={updateField("customSubject")}
              placeholder="Type a subject"
              type="text"
              value={form.customSubject}
            />
          </label>
          {subjectsError && (
            <p className="admin-announcement-error" role="alert">
              {subjectsError}{" "}
              <button className="admin-text-link" onClick={loadStaff} type="button">
                Try again
              </button>
            </p>
          )}
          <fieldset className="admin-class-picker">
            <legend>Classes to handle <span>(optional, choose multiple)</span></legend>
            {classes.map((item) => (
              <label className="admin-check" key={item.id}>
                <input
                  checked={form.classIds.includes(item.id)}
                  onChange={() => toggleClass(item.id)}
                  type="checkbox"
                />
                {item.name}
              </label>
            ))}
            {classes.length === 0 && (
              <p className="admin-announcement-empty">No classes available yet.</p>
            )}
          </fieldset>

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

          <button className="admin-publish-button" disabled={inviting} type="submit">
            {inviting ? "Sending invitation…" : "Send invitation"}
          </button>
        </form>
      </section>

      <section aria-labelledby="admin-staff-title" className="admin-panel admin-staff-panel" id="staff">
        <div className="admin-panel-heading">
          <div>
            <span className="admin-eyebrow">STAFF DIRECTORY</span>
            <h2 id="admin-staff-title">Staff at a glance</h2>
          </div>
          <span className="admin-subtle-badge">{loading ? "Loading…" : `${staff.length} total`}</span>
        </div>

        {actionError && (
          <p className="admin-announcement-error" role="alert">
            {actionError}
          </p>
        )}
        {listNotice && (
          <p className="admin-announcement-notice" role="status">
            {listNotice}
          </p>
        )}

        {loading && <p className="admin-announcement-empty">Loading staff…</p>}

        {!loading && loadError && (
          <p className="admin-announcement-error" role="alert">
            {loadError}{" "}
            <button className="admin-text-link" onClick={loadStaff} type="button">
              Try again
            </button>
          </p>
        )}

        {!loading && !loadError && staff.length === 0 && (
          <p className="admin-announcement-empty">No staff yet. Invite your first teacher above.</p>
        )}

        {!loading && !loadError && staff.length > 0 && (
          <div className="admin-staff-list">
            {staff.map((member) => {
              const displayName = member.full_name || member.email;
              const assignedClasses = assignmentSummary(member.id).map((entry) => entry.className);
              return (
                <div className="admin-staff-row" key={member.id}>
                  <span className="admin-staff-avatar">{getInitials(member.full_name, member.email)}</span>
                  <span className="admin-staff-details">
                    <strong>{displayName}</strong>
                    <small>
                      {member.subject || "No subject set"} · {member.email}
                    </small>
                    {assignedClasses.length > 0 && <small>{assignedClasses.join(", ")}</small>}
                  </span>
                  <select
                    aria-label={`Status for ${displayName}`}
                    className={`admin-presence admin-status-select ${STATUS_CLASS[member.status] ?? ""}`}
                    onChange={(event) => changeStatus(member.id, event.target.value)}
                    value={member.status}
                  >
                    {STATUS_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <div className="admin-staff-actions">
                    <button className="admin-student-view" onClick={() => setViewing(member)} type="button">
                      View
                    </button>
                    <button className="admin-student-view" onClick={() => openEdit(member)} type="button">
                      Edit
                    </button>
                    <button
                      className="admin-announcement-delete"
                      disabled={deletingId === member.id}
                      onClick={() => handleDelete(member)}
                      type="button"
                    >
                      {deletingId === member.id ? "Deleting…" : "Delete"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* View dialog */}
      {viewing && (
        <div
          className="admin-student-dialog-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setViewing(null);
          }}
        >
          <section
            aria-labelledby="admin-view-staff-title"
            aria-modal="true"
            className="admin-student-dialog"
            role="dialog"
          >
            <div className="admin-panel-heading">
              <div>
                <span className="admin-eyebrow">STAFF RECORD</span>
                <h2 id="admin-view-staff-title">{viewing.full_name || viewing.email}</h2>
              </div>
              <button
                aria-label="Close staff details"
                className="admin-student-dialog-close"
                onClick={() => setViewing(null)}
                type="button"
              >
                ×
              </button>
            </div>

            <dl className="admin-profile-details">
              <div><dt>Email</dt><dd>{viewing.email || "—"}</dd></div>
              <div><dt>Subject</dt><dd>{viewing.subject || "—"}</dd></div>
              <div><dt>Status</dt><dd>{statusLabel(viewing.status)}</dd></div>
              <div>
                <dt>Date added</dt>
                <dd>{viewing.created_at ? dateFormat.format(new Date(viewing.created_at)) : "—"}</dd>
              </div>
            </dl>

            <h3 className="admin-dialog-subheading">Teaching assignments</h3>
            {!assignmentsLoaded && (
              <p className="admin-announcement-empty">Teaching assignments are not set up yet.</p>
            )}
            {assignmentsLoaded && viewingSummary.length === 0 && (
              <p className="admin-announcement-empty">No classes or subjects assigned yet.</p>
            )}
            {viewingSummary.length > 0 && (
              <dl className="admin-profile-details">
                {viewingSummary.map((entry) => (
                  <div key={entry.id}>
                    <dt>{entry.className}</dt>
                    <dd>{entry.subjects.join(", ")}</dd>
                  </div>
                ))}
              </dl>
            )}

            <div className="admin-form-actions">
              <button className="admin-publish-button" onClick={() => openEdit(viewing)} type="button">
                Edit teacher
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
            aria-labelledby="admin-edit-staff-title"
            aria-modal="true"
            className="admin-student-dialog"
            role="dialog"
          >
            <div className="admin-panel-heading">
              <div>
                <span className="admin-eyebrow">EDIT STAFF</span>
                <h2 id="admin-edit-staff-title">{editing.full_name || editing.email}</h2>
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
              <label>
                Full name
                <input
                  onChange={(event) => setEditForm((c) => ({ ...c, fullName: event.target.value }))}
                  required
                  type="text"
                  value={editForm.fullName}
                />
              </label>
              <label>
                Email <span>(cannot be changed here)</span>
                <input disabled readOnly type="email" value={editing.email ?? ""} />
              </label>
              <label>
                Subject <span>(optional)</span>
                <input
                  onChange={(event) => setEditForm((c) => ({ ...c, subject: event.target.value }))}
                  placeholder="e.g. Mathematics"
                  type="text"
                  value={editForm.subject}
                />
              </label>
              <label>
                Status
                <select
                  onChange={(event) => setEditForm((c) => ({ ...c, status: event.target.value }))}
                  value={editForm.status}
                >
                  {STATUS_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="admin-announcement-body">
                <span className="admin-photo-label">
                  Teaching assignments <span>(the subjects this teacher teaches in each class)</span>
                </span>
                {!assignmentsLoaded ? (
                  <p className="admin-announcement-empty">
                    Teaching assignments are not available yet. Run teacher-assignments.sql in Supabase first.
                  </p>
                ) : (
                  <div className="admin-assign-grid">
                    {classes.map((c) => {
                      const subjects = subjectsByClass.get(c.id) ?? [];
                      return (
                        <fieldset className="admin-class-picker admin-assign-class" key={c.id}>
                          <legend>{c.name}</legend>
                          {subjects.length === 0 && <small>No subjects set for this class.</small>}
                          {subjects.map((subject) => {
                            const key = `${c.id}:${subject.id}`;
                            return (
                              <label className="admin-check" key={key}>
                                <input
                                  checked={editSelected.includes(key)}
                                  onChange={() => toggleAssignment(key)}
                                  type="checkbox"
                                />
                                {subject.name}
                              </label>
                            );
                          })}
                        </fieldset>
                      );
                    })}
                  </div>
                )}
              </div>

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