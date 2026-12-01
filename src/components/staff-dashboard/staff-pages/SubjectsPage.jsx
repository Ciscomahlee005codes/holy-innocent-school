import { useState } from "react";

export default function SubjectsPage({ subjects, addAcademicRecord }) {
  const [newSubject, setNewSubject] = useState("");

  function submitSubject(event) {
    event.preventDefault();
    if (addAcademicRecord("subject", newSubject)) setNewSubject("");
  }

  return (
    <section className="sd-panel sd-page-panel">
      <div className="sd-panel-heading"><div><span className="sd-kicker">Academic year 2026/2027</span><h3>My Subjects</h3></div></div>
      <p className="sd-panel-copy">Subjects assigned for the current academic year and results entry.</p>
      <form className="sd-inline-form sd-record-form" onSubmit={submitSubject}>
        <label>Subject name<input value={newSubject} onChange={(event) => setNewSubject(event.target.value)} placeholder="e.g. Biology" required /></label>
        <button className="sd-primary-btn" type="submit">Add subject</button>
      </form>
      <div className="sd-record-groups sd-single-record-group">
        <div><h4>Subjects <span>{subjects.length}</span></h4><div className="sd-chip-list">{subjects.map((name) => <span className="sd-chip" key={name}>{name}</span>)}</div></div>
      </div>
    </section>
  );
}
