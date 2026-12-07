import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "../../../Context/AuthContext.jsx";
import { supabase } from "../../../lib/supabase.js";
import { checkPhoto } from "../../../lib/studentPhotos.js";
import { getStaffPhotoUrls, removeStaffPhoto, uploadStaffPhoto } from "../../../lib/profilePhotos.js";
import { useTeacherAssignments } from "../../../hooks/useTeacherAssignments.js";
import { SCHOOL_NAME } from "../../../lib/school.js";
// ^ if this file sits directly in staff-dashboard/ (not in a pages/ folder), remove one "../" from each path

const PROFILE_COLUMNS = "id, full_name, email, phone, photo_path, staff_number, role, status, subject, created_at";

const STATUS_LABELS = { active: "Active", on_leave: "On leave", inactive: "Inactive", invited: "Invited" };
const ROLE_LABELS = { teacher: "Teacher", admin: "Administrator" };

const dateFormat = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "long", year: "numeric" });

function getInitials(name, email) {
  const parts = (name || email || "?").trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "?";
}

// Digits, spaces, + and - only, 7 to 20 characters (or empty)
function phoneProblem(phone) {
  if (phone === "") return "";
  if (!/^[0-9+\-\s]+$/.test(phone)) return "Use only numbers, spaces, + and -.";
  if (phone.length < 7 || phone.length > 20) return "Enter a phone number between 7 and 20 characters.";
  return "";
}

export default function ProfilePage() {
  const { user, refreshProfile } = useAuth(); // refreshProfile is optional (see the note after this file)
  const userId = user?.id;
  const { assignments, loading: loadLoading, error: loadError } = useTeacherAssignments(userId);

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [photoUrl, setPhotoUrl] = useState(null);

  const [form, setForm] = useState({ fullName: "", phone: "" });
  const [saving, setSaving] = useState(false);
  const [detailsMessage, setDetailsMessage] = useState(null); // { type: "error" | "info", text }

  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoMessage, setPhotoMessage] = useState(null);
  const fileInput = useRef(null);

  const [passwords, setPasswords] = useState({ next: "", confirm: "" });
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState(null);

  const loadProfile = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError("");

    const { data, error: queryError } = await supabase
      .from("profiles")
      .select(PROFILE_COLUMNS)
      .eq("id", userId)
      .maybeSingle();

    if (queryError || !data) {
      console.error("Profile failed to load:", queryError);
      setError("Could not load your profile. Check your connection and try again.");
    } else {
      setProfile(data);
      setForm({ fullName: data.full_name ?? "", phone: data.phone ?? "" });
    }
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  // Link for the photo
  const photoPath = profile?.photo_path;
  useEffect(() => {
    if (!photoPath) {
      setPhotoUrl(null);
      return undefined;
    }
    let active = true;
    getStaffPhotoUrls([photoPath]).then((urls) => {
      if (active) setPhotoUrl(urls[photoPath] ?? null);
    });
    return () => {
      active = false;
    };
  }, [photoPath]);

  // The classes and subjects, grouped by class
  const classAssignments = useMemo(() => {
    const byClass = new Map();
    assignments.forEach((row) => {
      if (!row.classes || !row.subjects) return;
      const entry = byClass.get(row.class_id) ?? {
        id: row.class_id,
        className: row.classes.name,
        sortOrder: row.classes.sort_order,
        subjects: [],
      };
      entry.subjects.push(row.subjects.name);
      byClass.set(row.class_id, entry);
    });
    return [...byClass.values()]
      .map((entry) => ({ ...entry, subjects: entry.subjects.sort((a, b) => a.localeCompare(b)) }))
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [assignments]);

  /* ---------- Photo ---------- */

  async function handlePhotoPick(event) {
    const file = event.target.files?.[0];
    event.target.value = ""; // lets the same file be chosen again later
    if (!file) return;

    const problem = checkPhoto(file);
    if (problem) {
      setPhotoMessage({ type: "error", text: problem });
      return;
    }

    setPhotoBusy(true);
    setPhotoMessage(null);
    try {
      const newPath = await uploadStaffPhoto(userId, file);
      const { data, error: updateError } = await supabase
        .from("profiles")
        .update({ photo_path: newPath })
        .eq("id", userId)
        .select(PROFILE_COLUMNS)
        .single();

      if (updateError) {
        await removeStaffPhoto(newPath); // don't leave an unused file behind
        throw updateError;
      }
      await removeStaffPhoto(profile.photo_path); // the old photo is no longer needed
      setProfile(data);
      refreshProfile?.();
      setPhotoMessage({ type: "info", text: "Your photo has been updated." });
    } catch (photoError) {
      console.error("Photo update failed:", photoError);
      setPhotoMessage({ type: "error", text: "Could not update your photo. Please try again." });
    }
    setPhotoBusy(false);
  }

  async function handlePhotoRemove() {
    if (!window.confirm("Remove your profile photo?")) return;

    setPhotoBusy(true);
    setPhotoMessage(null);
    const { data, error: updateError } = await supabase
      .from("profiles")
      .update({ photo_path: null })
      .eq("id", userId)
      .select(PROFILE_COLUMNS)
      .single();

    if (updateError) {
      console.error("Photo removal failed:", updateError);
      setPhotoMessage({ type: "error", text: "Could not remove your photo. Please try again." });
    } else {
      await removeStaffPhoto(profile.photo_path);
      setProfile(data);
      refreshProfile?.();
      setPhotoMessage({ type: "info", text: "Your photo has been removed." });
    }
    setPhotoBusy(false);
  }

  /* ---------- Details ---------- */

  async function handleSaveDetails(event) {
    event.preventDefault();
    setDetailsMessage(null);

    const fullName = form.fullName.trim();
    const phone = form.phone.trim();
    if (fullName.length < 2) {
      setDetailsMessage({ type: "error", text: "Enter your full name." });
      return;
    }
    const problem = phoneProblem(phone);
    if (problem) {
      setDetailsMessage({ type: "error", text: problem });
      return;
    }

    setSaving(true);
    const { data, error: updateError } = await supabase
      .from("profiles")
      .update({ full_name: fullName, phone: phone || null })
      .eq("id", userId)
      .select(PROFILE_COLUMNS)
      .single();
    setSaving(false);

    if (updateError) {
      console.error("Profile update failed:", updateError);
      setDetailsMessage({ type: "error", text: "Could not save your details. Please try again." });
      return;
    }
    setProfile(data);
    refreshProfile?.();
    setDetailsMessage({ type: "info", text: "Your details have been saved." });
  }

  /* ---------- Password ---------- */

  async function handleChangePassword(event) {
    event.preventDefault();
    setPasswordMessage(null);

    if (passwords.next.length < 8) {
      setPasswordMessage({ type: "error", text: "Use at least 8 characters." });
      return;
    }
    if (passwords.next !== passwords.confirm) {
      setPasswordMessage({ type: "error", text: "The two passwords do not match." });
      return;
    }

    setPasswordBusy(true);
    const { error: passwordError } = await supabase.auth.updateUser({ password: passwords.next });
    setPasswordBusy(false);

    if (passwordError) {
      setPasswordMessage({ type: "error", text: passwordError.message });
      return;
    }
    setPasswords({ next: "", confirm: "" });
    setPasswordMessage({ type: "info", text: "Your password has been changed." });
  }

  /* ---------- Page ---------- */

  if (loading) {
    return (
      <section className="sd-panel sd-page-panel sd-profile-page">
        <p className="sd-empty">Loading your profile…</p>
      </section>
    );
  }

  if (error || !profile) {
    return (
      <section className="sd-panel sd-page-panel">
        <p className="sd-empty" role="alert">
          {error || "Your profile could not be found."}{" "}
          <button className="sd-link-btn" onClick={loadProfile} type="button">
            Try again
          </button>
        </p>
      </section>
    );
  }

  const displayName = profile.full_name || profile.email;
  const messageClass = (message) =>
    `sd-sheet-message${message?.type === "error" ? " sd-sheet-message-error" : ""}`;

  return (
    <section className="sd-panel sd-page-panel">
      <div className="sd-panel-heading">
        <div>
          <span className="sd-kicker">Account information</span>
          <h3>My Profile</h3>
        </div>
        <span className="sd-demo-pill sd-profile-status">{STATUS_LABELS[profile.status] ?? profile.status}</span>
      </div>

      <div className="sd-profile-card">
        <span className="sd-profile-avatar">
          {photoUrl ? <img alt={`Photo of ${displayName}`} src={photoUrl} /> : getInitials(profile.full_name, profile.email)}
        </span>
        <div className="sd-profile-identity">
          <span className="sd-profile-eyebrow">STAFF ACCOUNT</span>
          <h4>{displayName}</h4>
          <p>
            {ROLE_LABELS[profile.role] ?? profile.role}
            {profile.subject ? ` · ${profile.subject}` : ""} · {SCHOOL_NAME}
          </p>
          <div className="sd-profile-photo-actions">
            <input
              accept="image/jpeg,image/png,image/webp"
              hidden
              onChange={handlePhotoPick}
              ref={fileInput}
              type="file"
            />
            <button
              className="sd-secondary-btn"
              disabled={photoBusy}
              onClick={() => fileInput.current?.click()}
              type="button"
            >
              {photoBusy ? "Working…" : profile.photo_path ? "Change photo" : "Add photo"}
            </button>
            {profile.photo_path && (
              <button className="sd-secondary-btn" disabled={photoBusy} onClick={handlePhotoRemove} type="button">
                Remove photo
              </button>
            )}
          </div>
          {photoMessage && (
            <p className={messageClass(photoMessage)} role={photoMessage.type === "error" ? "alert" : "status"}>
              {photoMessage.text}
            </p>
          )}
        </div>
      </div>

      <div className="sd-profile-details">
        <div>
          <span>Full name</span>
          <strong>{profile.full_name || "—"}</strong>
        </div>
        <div>
          <span>Role</span>
          <strong>{ROLE_LABELS[profile.role] ?? profile.role}</strong>
        </div>
        <div>
          <span>Staff ID</span>
          <strong>{profile.staff_number || "—"}</strong>
        </div>
        <div>
          <span>Email address</span>
          <strong>{profile.email || user?.email || "—"}</strong>
        </div>
        <div>
          <span>Phone number</span>
          <strong>{profile.phone || "—"}</strong>
        </div>
        <div>
          <span>Joined</span>
          <strong>{profile.created_at ? dateFormat.format(new Date(profile.created_at)) : "—"}</strong>
        </div>
      </div>

      <section aria-labelledby="sd-profile-edit-heading" className="sd-profile-section">
        <span className="sd-kicker">Your details</span>
        <h4 id="sd-profile-edit-heading">Edit my details</h4>
        <form className="sd-profile-form" onSubmit={handleSaveDetails}>
          <label>
            Full name
            <input
              onChange={(event) => setForm((current) => ({ ...current, fullName: event.target.value }))}
              required
              type="text"
              value={form.fullName}
            />
          </label>
          <label>
            Phone number
            <input
              autoComplete="tel"
              inputMode="tel"
              onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value }))}
              placeholder="e.g. 08012345678"
              type="tel"
              value={form.phone}
            />
          </label>
          <label>
            Email address <span className="sd-profile-hint">(contact the school office to change it)</span>
            <input disabled readOnly type="email" value={profile.email ?? ""} />
          </label>
          <div className="sd-profile-form-actions">
            <button className="sd-primary-btn" disabled={saving} type="submit">
              {saving ? "Saving…" : "Save details"}
            </button>
            {detailsMessage && (
              <span
                className={messageClass(detailsMessage)}
                role={detailsMessage.type === "error" ? "alert" : "status"}
              >
                {detailsMessage.text}
              </span>
            )}
          </div>
        </form>
      </section>

      <section aria-labelledby="sd-profile-load-heading" className="sd-profile-load">
        <div className="sd-profile-load-heading">
          <div>
            <span className="sd-kicker">Teaching load</span>
            <h4 id="sd-profile-load-heading">My Classes &amp; Subjects</h4>
          </div>
          <span>{loadLoading ? "…" : `${classAssignments.length} ${classAssignments.length === 1 ? "class" : "classes"}`}</span>
        </div>
        <div className="sd-profile-assignment-list">
          {classAssignments.map(({ id, className, subjects }) => (
            <div className="sd-profile-assignment-row" key={id}>
              <span className="sd-class-badge">{className}</span>
              <div className="sd-chip-list">
                {subjects.map((subject) => (
                  <span className="sd-chip" key={subject}>
                    {subject}
                  </span>
                ))}
              </div>
            </div>
          ))}
          {loadError && (
            <p className="sd-empty" role="alert">
              {loadError}
            </p>
          )}
          {!loadLoading && !loadError && classAssignments.length === 0 && (
            <p className="sd-empty">No classes or subjects have been assigned yet.</p>
          )}
        </div>
      </section>

      <section aria-labelledby="sd-profile-password-heading" className="sd-profile-section">
        <span className="sd-kicker">Security</span>
        <h4 id="sd-profile-password-heading">Change password</h4>
        <form className="sd-profile-form" onSubmit={handleChangePassword}>
          <label>
            New password
            <input
              autoComplete="new-password"
              minLength={8}
              onChange={(event) => setPasswords((current) => ({ ...current, next: event.target.value }))}
              required
              type="password"
              value={passwords.next}
            />
          </label>
          <label>
            Confirm new password
            <input
              autoComplete="new-password"
              minLength={8}
              onChange={(event) => setPasswords((current) => ({ ...current, confirm: event.target.value }))}
              required
              type="password"
              value={passwords.confirm}
            />
          </label>
          <div className="sd-profile-form-actions">
            <button className="sd-primary-btn" disabled={passwordBusy} type="submit">
              {passwordBusy ? "Saving…" : "Change password"}
            </button>
            {passwordMessage && (
              <span
                className={messageClass(passwordMessage)}
                role={passwordMessage.type === "error" ? "alert" : "status"}
              >
                {passwordMessage.text}
              </span>
            )}
          </div>
        </form>
      </section>
    </section>
  );
}