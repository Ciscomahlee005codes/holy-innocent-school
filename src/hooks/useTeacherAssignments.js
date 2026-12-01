import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase.js";

// The classes and subjects a teacher is assigned to (Admin > Staff > Edit > Teaching assignments).
// Returns { assignments, loading, error, reload }. Each assignment looks like
// { class_id, subject_id, classes: { id, name, sort_order }, subjects: { id, name } }
export function useTeacherAssignments(userId) {
  const [state, setState] = useState({ assignments: [], loading: true, error: "" });

  const load = useCallback(async () => {
    if (!userId) return;
    setState((current) => ({ ...current, loading: true, error: "" }));

    const { data, error } = await supabase
      .from("teacher_assignments")
      .select("class_id, subject_id, classes(id, name, sort_order), subjects(id, name)")
      .eq("teacher_id", userId);

    if (error) console.error("Could not load teacher assignments:", error);
    setState({
      assignments: data ?? [],
      loading: false,
      error: error ? "Could not load your classes and subjects. Check your connection and try again." : "",
    });
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  return { ...state, reload: load };
}