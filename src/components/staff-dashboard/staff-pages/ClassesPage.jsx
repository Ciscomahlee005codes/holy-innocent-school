import { useState } from "react";

export default function ClassesPage({ classes, students, addAcademicRecord }) {
  const [newClass, setNewClass] = useState("");

  function submitClass(event) {
    event.preventDefault();
    if (addAcademicRecord("class", newClass)) setNewClass("");
  }

  return (
    <section className="sd-panel sd-page-panel">
      <div className="sd-panel-heading"><div><span className="sd-kicker">Academic year 2026/2027</span><h3>My Classes</h3></div></div>
      <p className="sd-panel-copy">Classes available to organise students and enter results.</p>
      <form className="sd-inline-form sd-record-form" onSubmit={submitClass}>
        <label>Class name<input value={newClass} onChange={(event) => setNewClass(event.target.value)} placeholder="e.g. SSS 2" required /></label>
        <button className="sd-primary-btn" type="submit">Add class</button>
      </form>
      <div className="sd-record-groups sd-single-record-group">
        <div><h4>Classes <span>{classes.length}</span></h4><div className="sd-chip-list">{classes.map((name) => <span className="sd-chip" key={name}>{name}<small>{students.filter((student) => student.className === name).length} students</small></span>)}</div></div>
      </div>
    </section>
  );
}
