import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../../../lib/supabase.js";

// A row that swipes on phones (scroll-snap) and has arrow buttons on desktop
function Carousel({ label, children }) {
  const trackRef = useRef(null);

  function scrollCards(direction) {
    const track = trackRef.current;
    if (!track) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    track.scrollBy({
      left: direction * Math.max(track.clientWidth * 0.8, 220),
      behavior: reduceMotion ? "auto" : "smooth",
    });
  }

  return (
    <div className="admin-carousel">
      <button
        aria-label={`Scroll ${label} left`}
        className="admin-carousel-btn"
        onClick={() => scrollCards(-1)}
        type="button"
      >
        ‹
      </button>
      <div aria-label={label} className="admin-carousel-track" ref={trackRef} role="region" tabIndex={0}>
        {children}
      </div>
      <button
        aria-label={`Scroll ${label} right`}
        className="admin-carousel-btn"
        onClick={() => scrollCards(1)}
        type="button"
      >
        ›
      </button>
    </div>
  );
}

export default function AcademicsPage() {
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [selectedClassId, setSelectedClassId] = useState(null);
  const [editingSubjectId, setEditingSubjectId] = useState(null);
  const [editSubjectName, setEditSubjectName] = useState("");
  const [savingSubjectId, setSavingSubjectId] = useState(null);

  const [subjectName, setSubjectName] = useState("");
  const [chosenIds, setChosenIds] = useState([]);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [notice, setNotice] = useState("");

  const loadAcademics = useCallback(async () => {
    const [classResult, subjectResult] = await Promise.all([
      supabase
        .from("class_overview")
        .select("id, name, student_count, subject_count")
        .order("sort_order"),
      // class_subjects(class_id) lists which classes take each subject
      supabase.from("subjects").select("id, name, class_subjects(class_id)").order("name"),
    ]);

    if (classResult.error || subjectResult.error) {
      setError("Could not load the academic structure. Check your connection and try again.");
    } else {
      const classRows = classResult.data ?? [];
      setError("");
      setClasses(classRows);
      setSubjects(subjectResult.data ?? []);
      // first load: tick every class in the "add subject" form
      setChosenIds((current) => (current.length ? current : classRows.map((c) => c.id)));
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadAcademics();
  }, [loadAcademics]);

  const selectedClass = classes.find((c) => c.id === selectedClassId);
  const visibleSubjects = selectedClassId
    ? subjects.filter((s) => s.class_subjects.some((link) => link.class_id === selectedClassId))
    : subjects;

  function classLabel(subject) {
    const ids = subject.class_subjects.map((link) => link.class_id);
    if (ids.length === 0) return "Not assigned to a class";
    if (classes.length > 0 && ids.length === classes.length) return "All classes";
    return classes
      .filter((c) => ids.includes(c.id))
      .map((c) => c.name)
      .join(", ");
  }

  function toggleClass(id) {
    setChosenIds((current) =>
      current.includes(id) ? current.filter((x) => x !== id) : [...current, id]
    );
  }

  async function handleAddSubject(event) {
    event.preventDefault();
    setFormError("");
    setNotice("");

    const name = subjectName.trim();
    if (chosenIds.length === 0) {
      setFormError("Choose at least one class for this subject.");
      return;
    }

    setSaving(true);
    const { error: rpcError } = await supabase.rpc("add_subject", {
      p_name: name,
      p_class_ids: chosenIds,
    });
    setSaving(false);

    if (rpcError) {
      setFormError(
        rpcError.code === "23505"
          ? `${name} already exists.`
          : "Could not add the subject. Please try again."
      );
      return;
    }

    setNotice(`${name} has been added.`);
    setSubjectName("");
    setChosenIds(classes.map((c) => c.id));
    loadAcademics();
  }

  async function removeSubject(subject) {
    if (!window.confirm(`Remove ${subject.name}? It will be removed from every class.`)) return;

    setActionError("");
    const { error: deleteError } = await supabase.from("subjects").delete().eq("id", subject.id);
    if (deleteError) {
      setActionError("Could not remove that subject. Please try again.");
      return;
    }
    loadAcademics();
  }

  function startEditingSubject(subject) {
    setActionError("");
    setNotice("");
    setEditingSubjectId(subject.id);
    setEditSubjectName(subject.name);
  }

  function cancelEditingSubject() {
    setEditingSubjectId(null);
    setEditSubjectName("");
  }

  async function saveSubject(subject) {
    const name = editSubjectName.trim();
    if (!name) {
      setActionError("Enter a subject name before saving.");
      return;
    }

    setActionError("");
    setNotice("");
    setSavingSubjectId(subject.id);
    const { error: updateError } = await supabase
      .from("subjects")
      .update({ name })
      .eq("id", subject.id);
    setSavingSubjectId(null);

    if (updateError) {
      console.error("Update subject failed:", updateError);
      setActionError(
        updateError.code === "23505"
          ? `${name} already exists.`
          : "Could not update that subject. Please try again."
      );
      return;
    }

    setNotice(`${name} has been updated.`);
    cancelEditingSubject();
    await loadAcademics();
  }

  return (
    <div className="admin-academics-page">
      {/* Classes */}
      <section aria-labelledby="admin-classes-title" className="admin-panel admin-classes-panel">
        <div className="admin-panel-heading">
          <div>
            <span className="admin-eyebrow">ACADEMIC STRUCTURE</span>
            <h2 id="admin-classes-title">Classes</h2>
          </div>
          <span className="admin-subtle-badge">{loading ? "Loading…" : `${classes.length} classes`}</span>
        </div>

        {error && (
          <p className="admin-announcement-error" role="alert">
            {error}{" "}
            <button className="admin-text-link" onClick={loadAcademics} type="button">
              Try again
            </button>
          </p>
        )}
        {loading && <p className="admin-announcement-empty">Loading classes…</p>}
        {!loading && !error && classes.length === 0 && (
          <p className="admin-announcement-empty">No classes yet. Run academics.sql to add JSS 1 to SS 3.</p>
        )}

        {!loading && !error && classes.length > 0 && (
          <>
            <p className="admin-announcements-intro">Swipe through the classes. Tap one to see its subjects.</p>
            <Carousel label="Classes">
              {classes.map((item) => {
                const selected = item.id === selectedClassId;
                return (
                  <button
                    aria-pressed={selected}
                    className={`admin-class-card${selected ? " admin-class-card-active" : ""}`}
                    key={item.id}
                    onClick={() => setSelectedClassId(selected ? null : item.id)}
                    type="button"
                  >
                    <span className="admin-class-card-name">{item.name}</span>
                    <span>{item.student_count} students</span>
                    <small>{item.subject_count} subjects</small>
                  </button>
                );
              })}
            </Carousel>
          </>
        )}
      </section>

      {/* Subjects */}
      <section aria-labelledby="admin-subjects-title" className="admin-panel admin-subjects-panel">
        <div className="admin-panel-heading">
          <div>
            <span className="admin-eyebrow">{selectedClass ? selectedClass.name.toUpperCase() : "ALL CLASSES"}</span>
            <h2 id="admin-subjects-title">Subjects</h2>
          </div>
          <span className="admin-subtle-badge">{loading ? "Loading…" : `${visibleSubjects.length} subjects`}</span>
        </div>

        {selectedClass && (
          <p className="admin-announcements-intro">
            Showing subjects for {selectedClass.name}.{" "}
            <button className="admin-text-link" onClick={() => setSelectedClassId(null)} type="button">
              Show all subjects
            </button>
          </p>
        )}

        {actionError && (
          <p className="admin-announcement-error" role="alert">
            {actionError}
          </p>
        )}

        {!loading && !error && visibleSubjects.length === 0 && (
          <p className="admin-announcement-empty">
            {selectedClass ? `No subjects for ${selectedClass.name} yet.` : "No subjects yet. Add the first one below."}
          </p>
        )}

        {!loading && !error && visibleSubjects.length > 0 && (
          <Carousel label="Subjects">
            {visibleSubjects.map((subject) => {
              const isEditing = editingSubjectId === subject.id;
              const isSaving = savingSubjectId === subject.id;
              return (
                <article className="admin-subject-card" key={subject.id}>
                  {isEditing ? (
                    <form
                      className="admin-subject-edit-form"
                      onSubmit={(event) => {
                        event.preventDefault();
                        saveSubject(subject);
                      }}
                    >
                      <label>
                        Subject name
                        <input
                          autoFocus
                          maxLength={100}
                          onChange={(event) => setEditSubjectName(event.target.value)}
                          required
                          value={editSubjectName}
                        />
                      </label>
                      <p>{classLabel(subject)}</p>
                      <div className="admin-subject-actions">
                        <button className="admin-subject-edit-save" disabled={isSaving} type="submit">
                          {isSaving ? "Saving…" : "Save"}
                        </button>
                        <button
                          className="admin-subject-edit-cancel"
                          disabled={isSaving}
                          onClick={cancelEditingSubject}
                          type="button"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <h3>{subject.name}</h3>
                      <p>{classLabel(subject)}</p>
                      <div className="admin-subject-actions">
                        <button
                          aria-label={`Edit ${subject.name}`}
                          className="admin-subject-edit-button"
                          onClick={() => startEditingSubject(subject)}
                          type="button"
                        >
                          Edit
                        </button>
                        <button
                          aria-label={`Remove ${subject.name}`}
                          className="admin-announcement-delete"
                          onClick={() => removeSubject(subject)}
                          type="button"
                        >
                          Remove
                        </button>
                      </div>
                    </>
                  )}
                </article>
              );
            })}
          </Carousel>
        )}
      </section>

      {/* Add subject */}
      <section aria-labelledby="admin-add-subject-title" className="admin-panel" id="add-subject">
        <div className="admin-panel-heading">
          <div>
            <span className="admin-eyebrow">NEW SUBJECT</span>
            <h2 id="admin-add-subject-title">Add a subject</h2>
          </div>
        </div>

        <form className="admin-announcement-form" onSubmit={handleAddSubject}>
          <label className="admin-announcement-body">
            Subject name
            <input
              onChange={(event) => setSubjectName(event.target.value)}
              placeholder="e.g. Home Economics"
              required
              type="text"
              value={subjectName}
            />
          </label>

          <fieldset className="admin-announcement-body admin-class-picker">
            <legend>Taught in</legend>
            {classes.map((c) => (
              <label className="admin-check" key={c.id}>
                <input
                  checked={chosenIds.includes(c.id)}
                  onChange={() => toggleClass(c.id)}
                  type="checkbox"
                />
                {c.name}
              </label>
            ))}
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

          <button className="admin-publish-button" disabled={saving || classes.length === 0} type="submit">
            {saving ? "Adding…" : "Add subject"}
          </button>
        </form>
      </section>
    </div>
  );
}