import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase.js";

export const TERM_LABELS = { first: "First term", second: "Second term", third: "Third term" };

// "2026/2027" -> "2026/27" (for small badges)
export function shortSession(session) {
  return session.replace(/^(\d{4})\/\d{2}(\d{2})$/, "$1/$2");
}

// Returns { session: "2026/2027", term: "first" }, or null until it has loaded
export function useSchoolSettings() {
  const [settings, setSettings] = useState(null);

  useEffect(() => {
    let active = true;
    supabase
      .from("school_settings")
      .select("current_session, current_term")
      .maybeSingle()
      .then(({ data }) => {
        if (active && data) {
          setSettings({ session: data.current_session, term: data.current_term });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  return settings;
}