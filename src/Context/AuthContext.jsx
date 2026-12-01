import { createContext, useContext, useEffect, useState } from "react";
import { supabase } from "../lib/supabase.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  // undefined = still checking, null = signed out, object = signed in
  const [session, setSession] = useState(undefined);
  const [profile, setProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(true);

  // 1. Track the session. onAuthStateChange also fires once on load with the stored session.
  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
    });
    return () => subscription.unsubscribe();
  }, []);

  // 2. Load the profile (role) whenever the signed-in user changes.
  //    Kept outside onAuthStateChange on purpose: calling Supabase inside that callback can deadlock.
  const checking = session === undefined;
  const userId = session?.user?.id;

  useEffect(() => {
    if (checking) return;
    if (!userId) {
      setProfile(null);
      setProfileLoading(false);
      return;
    }
    let active = true;
    setProfileLoading(true);
    supabase
      .from("profiles")
      .select("id, full_name, role, status, staff_number, photo_path, subject")
      .eq("id", userId)
      .maybeSingle()
      .then(({ data }) => {
        if (!active) return;
        setProfile(data ?? null);
        setProfileLoading(false);
      });
    return () => {
      active = false;
    };
  }, [checking, userId]);

  // Sign in, then confirm this account really is an admin.
  async function signInAsAdmin(email, password) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { error: "Incorrect email or password." };

    const { data: p } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", data.user.id)
      .maybeSingle();

    if (p?.role !== "admin") {
      await supabase.auth.signOut();
      return { error: "This account does not have administrator access." };
    }
    return { error: null };
  }

  const signOut = () => supabase.auth.signOut();

  const value = {
    session,
    user: session?.user ?? null,
    profile,
    isAdmin: profile?.role === "admin",
    loading: checking || profileLoading,
    signInAsAdmin,
    signOut,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}