import { useAuth } from "../../../Context/AuthContext.jsx";

export default function AdminProfilePage() {
  const { profile, user } = useAuth();
  const fullName = profile?.full_name || user?.user_metadata?.full_name || "Administrator";
  const email = user?.email || "—";

  return (
    <section aria-labelledby="admin-profile-title" className="admin-panel admin-profile-panel">
      <div className="admin-panel-heading">
        <div>
          <span className="admin-eyebrow">ACCOUNT</span>
          <h2 id="admin-profile-title">Admin profile</h2>
        </div>
      </div>
      <div className="admin-profile-summary">
        <span aria-hidden="true" className="admin-profile-avatar">
          {(fullName.trim()[0] || email[0] || "A").toUpperCase()}
        </span>
        <div>
          <h3>{fullName}</h3>
          <p>School administrator</p>
        </div>
      </div>
      <dl className="admin-profile-details">
        <div><dt>Full name</dt><dd>{fullName}</dd></div>
        <div><dt>Email address</dt><dd>{email}</dd></div>
        <div><dt>Role</dt><dd>{profile?.role || "admin"}</dd></div>
      </dl>
    </section>
  );
}
