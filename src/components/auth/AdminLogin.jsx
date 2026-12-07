import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../Context/AuthContext.jsx";
import SchoolLogo from "../SchoolLogo.jsx";
import { SCHOOL_NAME } from "../../lib/school.js";
import "./AdminLogin.css";

export default function AdminLogin() {
  const { loading, isAdmin, signInAsAdmin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const destination = location.state?.from?.pathname || "/admin/dashboard";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  // Already signed in as admin? Skip the form.
  if (!loading && isAdmin) return <Navigate to={destination} replace />;

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    const { error: signInError } = await signInAsAdmin(email.trim(), password);
    setSubmitting(false);
    if (signInError) {
      setError(signInError);
      return;
    }
    navigate(destination, { replace: true });
  }

  return (
    <main className="admin-login">
      <Link className="admin-login-back" to="/">← School website</Link>
      <section aria-labelledby="admin-login-title" className="admin-login-card">
        <SchoolLogo className="admin-login-crest" />
        <p className="admin-login-kicker">{SCHOOL_NAME}</p>
        <h1 id="admin-login-title">Administrator sign in</h1>
        <p className="admin-login-intro">Sign in to manage school records, staff, and announcements.</p>

        <form onSubmit={handleSubmit}>
          <label htmlFor="admin-email">Email address</label>
          <input
            autoComplete="username"
            id="admin-email"
            name="email"
            onChange={(e) => setEmail(e.target.value)}
            placeholder="admin@school.edu"
            required
            type="email"
            value={email}
          />

          <label htmlFor="admin-password">Password</label>
          <div className="admin-login-password">
            <input
              autoComplete="current-password"
              id="admin-password"
              name="password"
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              required
              type={passwordVisible ? "text" : "password"}
              value={password}
            />
            <button
              aria-label={passwordVisible ? "Hide password" : "Show password"}
              onClick={() => setPasswordVisible((visible) => !visible)}
              type="button"
            >
              {passwordVisible ? "Hide" : "Show"}
            </button>
          </div>

          {error && (
            <p className="admin-login-error" role="alert">
              {error}
            </p>
          )}

          <button className="admin-login-submit" disabled={submitting} type="submit">
            {submitting ? "Signing in…" : "Continue to admin portal"}
            <span aria-hidden="true">→</span>
          </button>
        </form>
      </section>
    </main>
  );
}