import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "../../lib/supabase.js";
import { useAuth } from "../../Context/AuthContext.jsx";
import SchoolLogo from "../SchoolLogo.jsx";
import { SCHOOL_NAME } from "../../lib/school.js";
import "./AdminLogin.css"; // reuses the login card styles

export default function SetPassword() {
  const { session } = useAuth(); // undefined while checking, null if no valid link
  const navigate = useNavigate();

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    if (password.length < 8) return setError("Use at least 8 characters.");
    if (password !== confirm) return setError("The two passwords do not match.");

    setSubmitting(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setSubmitting(false);

    if (updateError) {
      setError(updateError.message);
      return;
    }
    navigate("/dashboard", { replace: true });
  }

  let body;
  if (session === undefined) {
    body = <p className="admin-login-intro" role="status">Checking your invitation…</p>;
  } else if (!session) {
    body = (
      <>
        <p className="admin-login-intro">
          This invitation link is invalid or has expired. Ask the school administrator to send you a new one.
        </p>
        <Link className="admin-login-back" style={{ position: "static" }} to="/login">
          Go to staff sign in
        </Link>
      </>
    );
  } else {
    body = (
      <form onSubmit={handleSubmit}>
        <label htmlFor="new-password">New password</label>
        <div className="admin-login-password">
          <input
            autoComplete="new-password"
            id="new-password"
            minLength={8}
            onChange={(e) => setPassword(e.target.value)}
            required
            type={showPassword ? "text" : "password"}
            value={password}
          />
          <button
            aria-label={showPassword ? "Hide new password" : "Show new password"}
            aria-pressed={showPassword}
            onClick={() => setShowPassword((visible) => !visible)}
            type="button"
          >
            {showPassword ? "Hide" : "Show"}
          </button>
        </div>

        <label htmlFor="confirm-password">Confirm password</label>
        <div className="admin-login-password">
          <input
            autoComplete="new-password"
            id="confirm-password"
            minLength={8}
            onChange={(e) => setConfirm(e.target.value)}
            required
            type={showConfirm ? "text" : "password"}
            value={confirm}
          />
          <button
            aria-label={showConfirm ? "Hide confirmation password" : "Show confirmation password"}
            aria-pressed={showConfirm}
            onClick={() => setShowConfirm((visible) => !visible)}
            type="button"
          >
            {showConfirm ? "Hide" : "Show"}
          </button>
        </div>

        {error && (
          <p className="admin-login-error" role="alert">
            {error}
          </p>
        )}

        <button className="admin-login-submit" disabled={submitting} type="submit">
          {submitting ? "Saving…" : "Save password and continue"}
          <span aria-hidden="true">→</span>
        </button>
      </form>
    );
  }

  return (
    <main className="admin-login">
      <section aria-labelledby="set-password-title" className="admin-login-card">
        <SchoolLogo className="admin-login-crest" />
        <p className="admin-login-kicker">{SCHOOL_NAME}</p>
        <h1 id="set-password-title">Set your password</h1>
        {session && (
          <p className="admin-login-intro">Welcome. Choose a password to finish setting up your staff account.</p>
        )}
        {body}
      </section>
    </main>
  );
}