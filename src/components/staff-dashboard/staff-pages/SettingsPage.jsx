import { useState } from "react";

export default function SettingsPage() {
  const [emailUpdates, setEmailUpdates] = useState(true);
  const [resultAlerts, setResultAlerts] = useState(true);

  return (
    <section className="sd-panel sd-page-panel">
      <div className="sd-panel-heading"><div><span className="sd-kicker">Portal preferences</span><h3>Settings</h3></div><span className="sd-demo-pill">Saved in this session</span></div>
      <div className="sd-settings-list">
        <label className="sd-setting-row"><span><strong>Email updates</strong><small>Receive school notices and staff updates by email.</small></span><input checked={emailUpdates} onChange={(event) => setEmailUpdates(event.target.checked)} type="checkbox" /></label>
        <label className="sd-setting-row"><span><strong>Result reminders</strong><small>Show reminders when results are ready for review.</small></span><input checked={resultAlerts} onChange={(event) => setResultAlerts(event.target.checked)} type="checkbox" /></label>
        <div className="sd-setting-row"><span><strong>Academic year</strong><small>Current school year used in the portal.</small></span><span className="sd-setting-value">2026 / 2027</span></div>
        <div className="sd-setting-row"><span><strong>Term</strong><small>Current academic term.</small></span><span className="sd-setting-value">First Term</span></div>
      </div>
    </section>
  );
}
