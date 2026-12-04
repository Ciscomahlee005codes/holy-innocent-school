import { useState } from "react";
import { supabase } from "../../../lib/supabase.js";
import { usePromotionPolicy } from "../../../hooks/usePromotionPolicy.js";
import { validatePromotionPolicy } from "../../../lib/promotion.js";

const CLASS_FIELDS = [
  ["jss1", "JSS 1"],
  ["jss2", "JSS 2"],
  ["jss3", "JSS 3"],
  ["ss1", "SS1"],
  ["ss2", "SS2"],
];

export default function PromotionPolicyPage() {
  const { policy, settingsKey, loading, error: loadError, reload } = usePromotionPolicy();
  const [editedPolicy, setEditedPolicy] = useState(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [notice, setNotice] = useState("");
  const draft = editedPolicy ?? policy;

  function updateTopLevel(field, value) {
    setEditedPolicy((current) => ({ ...(current ?? policy), [field]: value }));
    setNotice("");
    setSaveError("");
  }

  function updateClassRule(classKey, field, value) {
    setEditedPolicy((current) => ({
      ...(current ?? policy),
      classes: {
        ...(current ?? policy).classes,
        [classKey]: { ...(current ?? policy).classes[classKey], [field]: value },
      },
    }));
    setNotice("");
    setSaveError("");
  }

  async function savePolicy(event) {
    event.preventDefault();
    setSaveError("");
    setNotice("");
    const validationError = validatePromotionPolicy(draft);
    if (validationError) {
      setSaveError(validationError);
      return;
    }
    if (!settingsKey?.session || !settingsKey?.term) {
      setSaveError("School session settings are incomplete. Update them before saving this policy.");
      return;
    }

    setSaving(true);
    try {
      const { data, error: updateError } = await supabase
        .from("school_settings")
        .update({ promotion_policy: draft })
        .eq("current_session", settingsKey.session)
        .eq("current_term", settingsKey.term)
        .select("current_session");

      if (updateError) {
        console.error("Promotion policy failed to save:", updateError);
        setSaveError("Could not save the promotion policy. Check administrator access and try again.");
        return;
      }
      if (!data?.length) {
        setSaveError("No matching school settings record was updated. Refresh and try again.");
        return;
      }

      setNotice("Promotion policy saved. It will be used for report-card decisions.");
      setEditedPolicy(null);
      await reload();
    } catch (updateError) {
      console.error("Promotion policy request failed:", updateError);
      setSaveError("Could not save the promotion policy. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="admin-promotion-title" className="admin-panel admin-promotion-panel">
      <div className="admin-panel-heading">
        <div>
          <span className="admin-eyebrow">ACADEMIC MANAGEMENT</span>
          <h2 id="admin-promotion-title">Promotion policy</h2>
        </div>
      </div>
      <p className="admin-promotion-intro">
        Configure pass and repetition rules used on report cards. A disciplinary review flag is not an expulsion
        decision; any disciplinary action remains subject to management approval and school procedures.
      </p>

      {loading && <p className="admin-announcement-empty" role="status">Loading promotion policy…</p>}
      {loadError && (
        <p className="admin-announcement-error" role="alert">
          {loadError}{" "}
          <button className="admin-text-link" onClick={reload} type="button">Try again</button>
        </p>
      )}
      {notice && <p className="admin-announcement-notice" role="status">{notice}</p>}
      {saveError && <p className="admin-announcement-error" role="alert">{saveError}</p>}

      {!loading && draft && (
        <form className="admin-promotion-form" onSubmit={savePolicy}>
          <div className="admin-promotion-global">
            <label>
              Pass mark (%)
              <input
                max="100"
                min="0"
                onChange={(event) => updateTopLevel("passMark", Number(event.target.value))}
                required
                type="number"
                value={draft.passMark}
              />
            </label>
            <label>
              Failed subjects for disciplinary review
              <input
                min="1"
                onChange={(event) => updateTopLevel("disciplinaryReviewFailedAt", Number(event.target.value))}
                required
                type="number"
                value={draft.disciplinaryReviewFailedAt}
              />
            </label>
            <p>
              Compulsory for promotion: <strong>English Language and Mathematics</strong>.
            </p>
          </div>

          <div className="admin-promotion-rule-grid">
            {CLASS_FIELDS.map(([key, label]) => {
              const rule = draft.classes[key];
              return (
                <fieldset className="admin-promotion-rule" key={key}>
                  <legend>{label}</legend>
                  <label>
                    Subjects in class
                    <input
                      min="1"
                      onChange={(event) => updateClassRule(key, "subjectCount", Number(event.target.value))}
                      required
                      type="number"
                      value={rule.subjectCount}
                    />
                  </label>
                  <label>
                    Minimum subjects to pass
                    <input
                      min="1"
                      onChange={(event) => updateClassRule(key, "minimumPasses", Number(event.target.value))}
                      required
                      type="number"
                      value={rule.minimumPasses}
                    />
                  </label>
                  <label>
                    Failed subjects to repeat
                    <input
                      min="1"
                      onChange={(event) => updateClassRule(key, "repeatAtFailed", Number(event.target.value))}
                      required
                      type="number"
                      value={rule.repeatAtFailed}
                    />
                  </label>
                </fieldset>
              );
            })}
          </div>

          <section aria-labelledby="admin-ss3-title" className="admin-promotion-ss3">
            <span className="admin-eyebrow">SEPARATE FINAL-YEAR PROCESS</span>
            <h3 id="admin-ss3-title">SS3 graduation and external examinations</h3>
            <p>
              SS3 does not receive an automatic promotion or repetition decision. Report cards flag a final-year
              review so management can confirm these separately configured requirements.
            </p>
            <label>
              Graduation requirements
              <textarea
                onChange={(event) => updateTopLevel("ss3GraduationRequirements", event.target.value)}
                placeholder="Enter the school's graduation requirements"
                rows={3}
                value={draft.ss3GraduationRequirements}
              />
            </label>
            <label>
              External examination requirements
              <textarea
                onChange={(event) => updateTopLevel("ss3ExternalExamRequirements", event.target.value)}
                placeholder="Enter requirements for external examinations"
                rows={3}
                value={draft.ss3ExternalExamRequirements}
              />
            </label>
          </section>

          <div className="admin-promotion-actions">
            <button className="admin-publish-button" disabled={saving} type="submit">
              {saving ? "Saving…" : "Save promotion policy"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
