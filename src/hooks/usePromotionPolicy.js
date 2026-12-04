import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase.js";
import { normalizePromotionPolicy } from "../lib/promotion.js";

async function readPromotionSettings() {
  const { data, error: queryError } = await supabase
    .from("school_settings")
    .select("current_session, current_term, promotion_policy")
    .maybeSingle();

  if (queryError) {
    console.error("Promotion policy failed to load:", queryError);
    return {
      error: "Could not load the promotion policy. Ask an administrator to check school settings.",
      policy: null,
      settingsKey: null,
    };
  }
  if (!data) {
    return {
      error: "School settings are not configured, so promotion decisions cannot be calculated.",
      policy: null,
      settingsKey: null,
    };
  }
  return {
    error: "",
    policy: normalizePromotionPolicy(data.promotion_policy),
    settingsKey: { session: data.current_session, term: data.current_term },
  };
}

export function usePromotionPolicy() {
  const [policy, setPolicy] = useState(null);
  const [settingsKey, setSettingsKey] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const result = await readPromotionSettings();
      setError(result.error);
      setPolicy(result.policy);
      setSettingsKey(result.settingsKey);
    } catch (loadError) {
      console.error("Promotion policy request failed:", loadError);
      setError("Could not load the promotion policy. Check your connection and try again.");
      setPolicy(null);
      setSettingsKey(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    readPromotionSettings()
      .then((result) => {
        if (!active) return;
        setError(result.error);
        setPolicy(result.policy);
        setSettingsKey(result.settingsKey);
        setLoading(false);
      })
      .catch((loadError) => {
        if (!active) return;
        console.error("Promotion policy request failed:", loadError);
        setError("Could not load the promotion policy. Check your connection and try again.");
        setPolicy(null);
        setSettingsKey(null);
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return { policy, settingsKey, loading, error, reload };
}
