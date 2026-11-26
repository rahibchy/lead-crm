import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/** The logged-in user and their profile, or null. Cached for one request. */
export const getSession = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return null;
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
  return { supabase, userId, profile };
});

/** Use at the top of every logged-in page/action. Removed users are signed out. */
export async function requireUser() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!session.profile?.active) redirect("/auth/removed");
  return { ...session, profile: session.profile };
}

/** Like requireUser, but only for the Admin. */
export async function requireAdmin() {
  const session = await requireUser();
  if (session.profile.role !== "admin") redirect("/?error=admin-only");
  return session;
}
