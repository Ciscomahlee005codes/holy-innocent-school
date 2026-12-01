import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { supabase } from "../../lib/supabase.js";
import { useAuth } from "../../Context/AuthContext.jsx";
import "./StaffLogin.css";

function SchoolCrest() {
  return (
    <svg viewBox="0 0 48 48" width="46" height="46" aria-hidden="true">
      <path d="M24 3 42 10v13c0 11-7.3 18.7-18 22C13.3 41.7 6 34 6 23V10z" fill="#c59a4a" />
      <path d="M24 12v23M15 20h18" stroke="#173c30" strokeWidth="3" strokeLinecap="round" />
      <path d="m18 31 6 4 6-4" fill="none" stroke="#173c30" strokeWidth="2" />
    </svg>
  );
}

// Same message whether the email or the password was wrong, so nobody can probe which emails exist
function friendlyAuthError(error) {
  if (error.status === 429) return "Too many attempts. Please wait a few minutes and try again.";
  if (/confirm/i.test(error.message)) {
    return "Please open your invitation email and set your password first.";
  }
  return "Incorrect email or password.";
}

export default function StaffLogin() {
  const { loading, session, profile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const destination = location.state?.from?.pathname || "/dashboard";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [message, setMessage] = useState(null); // { type: "error" | "info", text }

  const showError = (text) => setMessage({ type: "error", text });
  const showInfo = (text) => setMessage({ type: "info", text });

  // Already signed in? Skip the form.
  if (!loading && session && profile) {
    if (profile.role === "admin") return <Navigate to="/admin/dashboard" replace />;
    if (profile.role === "teacher" && profile.status !== "inactive") {
      return <Navigate to={destination} replace />;
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setMessage(null);
    setSubmitting(true);

    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      setSubmitting(false);
      showError(friendlyAuthError(error));
      return;
    }

    // Signed in. Now make sure this account really is a staff account.
    const { data: account, error: accountError } = await supabase
      .from("profiles")
      .select("role, status")
      .eq("id", data.user.id)
      .maybeSingle();

    if (accountError || !account) {
      await supabase.auth.signOut();
      setSubmitting(false);
      showError(
        accountError
          ? "Signed in, but your account could not be checked. Please try again."
          : "Signed in, but no staff account was found. Please contact the school office."
      );
      return;
    }

    if (account.role === "admin") {
      navigate("/admin/dashboard", { replace: true });
      return;
    }
    if (account.role !== "teacher") {
      await supabase.auth.signOut();
      setSubmitting(false);
      showError("This account does not have staff access.");
      return;
    }
    if (account.status === "inactive") {
      await supabase.auth.signOut();
      setSubmitting(false);
      showError("Your account has been deactivated. Please contact the school office.");
      return;
    }

    navigate(destination, { replace: true });
  }

  async function handleForgotPassword() {
    setMessage(null);
    const trimmed = email.trim();
    if (!trimmed) {
      showError("Enter your email address above, then choose Forgot password.");
      return;
    }

    setResetting(true);
    const { error } = await supabase.auth.resetPasswordForEmail(trimmed, {
      redirectTo: `${window.location.origin}/set-password`,
    });
    setResetting(false);

    if (error) {
      showError(
        error.status === 429
          ? "Too many requests. Please wait a few minutes and try again."
          : "Could not send the reset email. Please try again or contact the school office."
      );
      return;
    }
    // Same answer whether or not the email has an account
    showInfo("If an account exists for that email, a password reset link is on its way. Check your inbox.");
  }

  return (
    <main className="staff-login">
      <section className="staff-login-visual" aria-label="Holy Innocents Secondary School">
        <Link className="staff-login-brand" to="/">
          <SchoolCrest />
          <span>
            Holy Innocents
            <small>Secondary School · Amagunze</small>
          </span>
        </Link>
        <div className="staff-login-quote">
          <span className="staff-login-kicker">Staff portal</span>
          <h1>Every great school is built by people who care.</h1>
          <p>Thank you for the work you do for our students and community.</p>
        </div>
        <span className="staff-login-location">Amagunze · Nkanu East · Enugu State</span>
      </section>

      <section className="staff-login-panel">
        <Link className="staff-login-back" to="/">← Back to school website</Link>
        <div className="staff-login-form-wrap">
          <SchoolCrest />
          <p className="staff-login-kicker">Welcome back</p>
          <h2>Sign in to your account</h2>
          <p className="staff-login-intro">
            Use the email address the school invited you with.
          </p>

          <form onSubmit={handleSubmit}>
            <label htmlFor="staff-email">Email address</label>
            <input
              autoComplete="username"
              id="staff-email"
              name="email"
              onChange={(event) => setEmail(event.target.value)}
              placeholder="name@school.edu"
              required
              type="email"
              value={email}
            />

            <div className="staff-login-password-label">
              <label htmlFor="staff-password">Password</label>
              <button
                className="staff-login-text-button"
                disabled={resetting}
                onClick={handleForgotPassword}
                type="button"
              >
                {resetting ? "Sending…" : "Forgot password?"}
              </button>
            </div>
            <div className="staff-login-password-field">
              <input
                autoComplete="current-password"
                id="staff-password"
                name="password"
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Enter your password"
                required
                type={passwordVisible ? "text" : "password"}
                value={password}
              />
              <button
                aria-label={passwordVisible ? "Hide password" : "Show password"}
                className="staff-login-visibility"
                onClick={() => setPasswordVisible(!passwordVisible)}
                type="button"
              >
                {passwordVisible ? "Hide" : "Show"}
              </button>
            </div>

            <button className="staff-login-submit" disabled={submitting} type="submit">
              {submitting ? "Signing in…" : "Sign in"} <span aria-hidden="true">→</span>
            </button>
            <p
              aria-live="polite"
              className={`staff-login-message${message?.type === "error" ? " staff-login-message-error" : ""}`}
              role={message?.type === "error" ? "alert" : "status"}
            >
              {message?.text}
            </p>
          </form>

          <p className="staff-login-help">
            Need help accessing the portal? Please contact the school office.
          </p>
        </div>
        <p className="staff-login-copyright">© {new Date().getFullYear()} Holy Innocents Secondary School</p>
      </section>
    </main>
  );
}