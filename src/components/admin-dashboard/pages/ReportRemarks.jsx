import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../../../lib/supabase.js";

const COMMENT_MAX = 500;

// Small drawing pad. Saves the signature as a PNG data URL (kept well under the 200,000 character limit).
function SignaturePad({ busy, onCancel, onSave }) {
  const canvasRef = useRef(null);
  const drawing = useRef(false);
  const [hasInk, setHasInk] = useState(false);

  function point(event) {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) * canvas.width) / rect.width,
      y: ((event.clientY - rect.top) * canvas.height) / rect.height,
    };
  }

  function start(event) {
    event.preventDefault();
    const canvas = canvasRef.current;
    canvas.setPointerCapture(event.pointerId);
    const ctx = canvas.getContext("2d");
    const { x, y } = point(event);
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#111";
    ctx.beginPath();
    ctx.moveTo(x, y);
    drawing.current = true;
  }

  function move(event) {
    if (!drawing.current) return;
    const ctx = canvasRef.current.getContext("2d");
    const { x, y } = point(event);
    ctx.lineTo(x, y);
    ctx.stroke();
    setHasInk(true);
  }

  function stop() {
    drawing.current = false;
  }

  function clear() {
    const canvas = canvasRef.current;
    canvas.getContext("2d").clearRect(0, 0, canvas.width, canvas.height);
    setHasInk(false);
  }

  return (
    <div className="admin-report-remarks-signature-pad">
      <canvas
        height={120}
        onPointerCancel={stop}
        onPointerDown={start}
        onPointerLeave={stop}
        onPointerMove={move}
        onPointerUp={stop}
        ref={canvasRef}
        style={{
          width: "100%",
          height: "auto",
          aspectRatio: "320 / 120",
          border: "1px dashed #94a3b8",
          borderRadius: 8,
          background: "#fff",
          touchAction: "none",
          cursor: "crosshair",
        }}
        width={320}
      />
      <div className="admin-result-actions">
        <button
          className="admin-publish-button"
          disabled={!hasInk || busy}
          onClick={() => onSave(canvasRef.current.toDataURL("image/png"))}
          type="button"
        >
          {busy ? "Saving…" : "Save signature"}
        </button>
        <button className="admin-secondary-button" disabled={busy} onClick={clear} type="button">
          Clear
        </button>
        <button className="admin-secondary-button" disabled={busy} onClick={onCancel} type="button">
          Cancel
        </button>
      </div>
    </div>
  );
}

function SignatureImage({ src, alt }) {
  if (!src) return null;
  return <img alt={alt} className="admin-report-remarks-signature-image" src={src} />;
}

// Report card comments for every student in a class, for one session and term.
// The principal (admin) edits the principal's comment and signature.
// The class teacher's comment is shown read-only (teachers write it on their own page).
//
// Changes from the previous version:
//  - open by default, so the comment boxes are visible without an extra click
//  - one card per student instead of a wide table, so the comment box can never
//    be pushed off-screen by horizontal scrolling
//  - if the comments can't be loaded, the real reason is shown with a Try again
//    button, instead of the form silently never appearing
//  - slow, out-of-date responses are ignored when you switch class or term
export default function ReportRemarks({ classId, classLabel, session, term, students }) {
  const [open, setOpen] = useState(true);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [errorDetail, setErrorDetail] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const [userId, setUserId] = useState(null);
  const [myName, setMyName] = useState("");
  const [mySignature, setMySignature] = useState("");
  const [padOpen, setPadOpen] = useState(false);
  const [signOnSave, setSignOnSave] = useState(true);

  const [remarks, setRemarks] = useState({}); // student id -> saved row
  const [drafts, setDrafts] = useState({}); // student id -> principal comment being typed

  const requestRef = useRef(0);

  const load = useCallback(async () => {
    const requestId = ++requestRef.current;
    setLoading(true);
    setError("");
    setErrorDetail("");

    const { data: auth } = await supabase.auth.getUser();
    const uid = auth?.user?.id ?? null;
    if (requestId !== requestRef.current) return;
    setUserId(uid);

    const [remarkResult, signatureResult, profileResult] = await Promise.all([
      supabase
        .from("report_remarks")
        .select("*")
        .eq("class_id", classId)
        .eq("session", session)
        .eq("term", term),
      uid
        ? supabase.from("staff_signatures").select("signature").eq("user_id", uid).maybeSingle()
        : Promise.resolve({ data: null }),
      uid
        ? supabase.from("profiles").select("full_name").eq("id", uid).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    if (requestId !== requestRef.current) return; // a newer request took over

    if (remarkResult.error) {
      console.error("Load report remarks failed:", remarkResult.error);
      setError("Could not load the report card comments.");
      setErrorDetail(
        [remarkResult.error.code, remarkResult.error.message].filter(Boolean).join(": ")
      );
      setLoading(false);
      return;
    }
    if (signatureResult.error) console.error("Load signature failed:", signatureResult.error);
    if (profileResult.error) console.error("Load profile failed:", profileResult.error);

    const byStudent = Object.fromEntries((remarkResult.data ?? []).map((row) => [row.student_id, row]));
    setRemarks(byStudent);
    setDrafts(
      Object.fromEntries(
        Object.entries(byStudent).map(([studentId, row]) => [studentId, row.principal_comment ?? ""])
      )
    );
    setMySignature(signatureResult.data?.signature ?? "");
    setMyName(profileResult.data?.full_name ?? "");
    setLoaded(true);
    setLoading(false);
  }, [classId, session, term]);

  // A different sheet/class/term means different remarks
  useEffect(() => {
    requestRef.current += 1; // drop any response still on its way for the old sheet
    setLoaded(false);
    setRemarks({});
    setDrafts({});
    setNotice("");
    setError("");
    setErrorDetail("");
  }, [classId, session, term]);

  useEffect(() => {
    if (open && !loaded && !error) load();
  }, [open, loaded, error, load]);

  const draftOf = (studentId) => drafts[studentId] ?? "";
  const savedOf = (studentId) => remarks[studentId]?.principal_comment ?? "";

  const studentsToSave = students.filter((student) => {
    const commentChanged = draftOf(student.id).trim() !== savedOf(student.id);
    const needsSignature = signOnSave && mySignature && !remarks[student.id]?.principal_signature;
    return commentChanged || needsSignature;
  });

  async function saveMySignature(dataUrl) {
    if (!userId) {
      setError("You need to be signed in to save a signature.");
      return;
    }
    if (dataUrl.length >= 200000) {
      setError("That signature is too large. Draw a smaller one.");
      return;
    }
    setBusy(true);
    setError("");
    const { error: saveError } = await supabase
      .from("staff_signatures")
      .upsert({ user_id: userId, signature: dataUrl, updated_at: new Date().toISOString() });
    setBusy(false);
    if (saveError) {
      console.error("Save signature failed:", saveError);
      setError("Could not save your signature. Please try again.");
      return;
    }
    setMySignature(dataUrl);
    setPadOpen(false);
    setNotice("Your signature was saved. You can reuse it on every report card.");
  }

  async function saveAll() {
    setError("");
    setNotice("");

    for (const student of studentsToSave) {
      if (draftOf(student.id).length > COMMENT_MAX) {
        setError(`${student.name}'s comment is longer than ${COMMENT_MAX} characters.`);
        return;
      }
    }
    if (studentsToSave.length === 0) {
      setNotice("Nothing to save.");
      return;
    }

    const signedAt = new Date().toISOString();
    const payload = studentsToSave.map((student) => {
      const row = {
        student_id: student.id,
        class_id: classId,
        session,
        term,
        principal_comment: draftOf(student.id).trim() || null,
      };
      // Same keys on every row so the batch upsert is uniform
      if (signOnSave && mySignature) {
        row.principal_signature = mySignature;
        row.principal_name = myName || null;
        row.principal_signed_at = signedAt;
      }
      return row;
    });

    setBusy(true);
    const { error: saveError } = await supabase
      .from("report_remarks")
      .upsert(payload, { onConflict: "student_id,session,term" });
    setBusy(false);

    if (saveError) {
      console.error("Save report remarks failed:", saveError);
      setError("Could not save the comments. Please try again.");
      setErrorDetail([saveError.code, saveError.message].filter(Boolean).join(": "));
      return;
    }

    setNotice(`Saved comments for ${payload.length} student${payload.length === 1 ? "" : "s"}.`);
    setLoaded(false); // the effect above reloads the saved rows
  }

  return (
    <div className="admin-report-remarks-editor">
      <button
        aria-expanded={open}
        className="admin-report-remarks-toggle"
        onClick={() => setOpen((value) => !value)}
        type="button"
      >
        {open ? "Hide report card comments & signatures" : "Report card comments & signatures"}
      </button>

      {open && (
        <div className="admin-report-remarks-content">
          <p className="admin-report-remarks-context">
            {classLabel}, {session} · applies to the whole report card, not just this subject.
          </p>

          {loading && <p className="admin-report-remarks-state">Loading comments…</p>}
          {error && (
            <div className="admin-report-remarks-error" role="alert">
              <p style={{ margin: 0 }}>
                {error}{" "}
                {!loaded && (
                  <button className="admin-text-link" onClick={load} type="button">
                    Try again
                  </button>
                )}
              </p>
              {errorDetail && <small style={{ display: "block", opacity: 0.75 }}>{errorDetail}</small>}
            </div>
          )}
          {notice && (
            <p className="admin-report-remarks-notice" role="status">
              {notice}
            </p>
          )}

          {loaded && (
            <>
              <div className="admin-report-remarks-signature">
                <div>
                  <strong className="admin-report-remarks-subheading">Principal signature</strong>
                  <p>Save your signature once, then apply it to student report cards.</p>
                </div>
                {mySignature && !padOpen && <SignatureImage alt="Your saved signature" src={mySignature} />}
                {padOpen ? (
                  <SignaturePad busy={busy} onCancel={() => setPadOpen(false)} onSave={saveMySignature} />
                ) : (
                  <div className="admin-result-actions admin-report-remarks-signature-actions">
                    <button
                      className="admin-report-remarks-outline-button"
                      onClick={() => setPadOpen(true)}
                      type="button"
                    >
                      {mySignature ? "Draw a new signature" : "Draw your signature"}
                    </button>
                  </div>
                )}
                {mySignature && (
                  <label className="admin-report-remarks-sign-option">
                    <input
                      checked={signOnSave}
                      onChange={(event) => setSignOnSave(event.target.checked)}
                      type="checkbox"
                    />
                    Sign as principal when I save (students not yet signed)
                  </label>
                )}
              </div>

              {students.length === 0 ? (
                <p className="admin-report-remarks-state">
                  No students on this sheet to comment on.
                </p>
              ) : (
                <div className="admin-report-remarks-student-list">
                  {students.map((student) => {
                    const saved = remarks[student.id];
                    const value = draftOf(student.id);
                    return (
                      <article className="admin-report-remarks-student-card" key={student.id}>
                        <h3>{student.name}</h3>

                        <div className="admin-report-remarks-teacher-note">
                          <small>CLASS TEACHER</small>
                          {saved?.teacher_comment ? (
                            <>
                              <span>{saved.teacher_comment}</span>
                              <SignatureImage
                                alt={`Class teacher signature for ${student.name}`}
                                src={saved.teacher_signature}
                              />
                              {saved.teacher_name && (
                                <small className="admin-report-remarks-signed-by">{saved.teacher_name}</small>
                              )}
                            </>
                          ) : (
                            <span className="admin-report-remarks-no-comment">
                              No comment from the class teacher yet.
                            </span>
                          )}
                        </div>

                        <label className="admin-report-remarks-principal-field">
                          <span>Principal’s comment</span>
                          <textarea
                            aria-label={`Principal's comment for ${student.name}`}
                            disabled={busy}
                            maxLength={COMMENT_MAX}
                            onChange={(event) => {
                              const next = event.target.value;
                              setDrafts((current) => ({ ...current, [student.id]: next }));
                              setNotice("");
                            }}
                            placeholder="Write the principal's comment for this student"
                            rows={3}
                            value={value}
                          />
                          <small className="admin-report-remarks-counter">
                            {value.length}/{COMMENT_MAX}
                          </small>
                        </label>

                        <div className="admin-report-remarks-principal-signature">
                          {saved?.principal_signature ? (
                            <>
                              <SignatureImage
                                alt={`Principal signature for ${student.name}`}
                                src={saved.principal_signature}
                              />
                              <small>
                                Signed by {saved.principal_name ?? "Principal"}
                              </small>
                            </>
                          ) : (
                            <small>Not signed yet</small>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}

              <div className="admin-result-actions admin-report-remarks-save-actions">
                <button
                  className="admin-publish-button"
                  disabled={busy || studentsToSave.length === 0}
                  onClick={saveAll}
                  type="button"
                >
                  {busy
                    ? "Saving…"
                    : studentsToSave.length > 0
                      ? `Save comments (${studentsToSave.length})`
                      : "Save comments"}
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}