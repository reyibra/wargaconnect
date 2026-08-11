import { useEffect, useState, useCallback } from "react";
import type { User, Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export type AppRole = "superadmin" | "admin" | "bendahara" | "warga";

export type Profile = {
  id: string;
  nama: string;
  blok_rumah: string | null;
  no_hp: string | null;
  avatar_url: string | null;
  status?: string | null;
  profile_completed?: boolean | null;
  rejected_reason?: string | null;
  nik?: string | null;
};

type State = {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  roles: AppRole[];
  loading: boolean;
  rolesLoaded: boolean;
};

export function useAuth() {
  const [state, setState] = useState<State>({
    user: null,
    session: null,
    profile: null,
    roles: [],
    loading: true,
    rolesLoaded: false,
  });

  const loadExtras = useCallback(async (user: User | null) => {
    if (!user) {
      setState((s) => ({ ...s, profile: null, roles: [], rolesLoaded: true }));
      return;
    }
    const [{ data: profile }, { data: rolesData }] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).maybeSingle(),
      supabase.from("user_roles").select("role").eq("user_id", user.id),
    ]);
    setState((s) => ({
      ...s,
      profile: (profile as Profile | null) ?? null,
      roles: (rolesData ?? []).map((r: { role: AppRole }) => r.role),
      rolesLoaded: true,
    }));
  }, []);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      setState((s) => ({
        ...s,
        session,
        user: session?.user ?? null,
        loading: false,
        rolesLoaded: session?.user ? false : true,
      }));
      // defer extras
      setTimeout(() => {
        void loadExtras(session?.user ?? null);
      }, 0);
    });
    supabase.auth.getSession().then(({ data: { session } }) => {
      setState((s) => ({
        ...s,
        session,
        user: session?.user ?? null,
        loading: false,
        rolesLoaded: session?.user ? false : true,
      }));
      void loadExtras(session?.user ?? null);
    });
    return () => sub.subscription.unsubscribe();
  }, [loadExtras]);

  const primaryRole: AppRole = state.roles.includes("superadmin")
    ? "superadmin"
    : state.roles.includes("admin")
      ? "admin"
      : state.roles.includes("bendahara")
        ? "bendahara"
        : "warga";

  return { ...state, primaryRole, hasRole: (r: AppRole) => state.roles.includes(r) };
}

export function homeForRole(role: AppRole): string {
  if (role === "superadmin") return "/superadmin";
  if (role === "admin") return "/admin";
  if (role === "bendahara") return "/bendahara";
  return "/warga";
}

export function getRoleLabel(role: AppRole): string {
  switch (role) {
    case "superadmin":
      return "Admin RT 008/001";
    case "admin":
      return "Ketua RT 008/001";
    case "bendahara":
      return "Bendahara RT 008/001";
    case "warga":
      return "Warga RT 008/001";
    default:
      return role;
  }
}
