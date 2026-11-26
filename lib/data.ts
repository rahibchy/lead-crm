import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

/** Projects the current user can see (RLS filters), archived last. */
export const getProjects = cache(async () => {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("projects").select("id, name, archived, is_demo").order("name");
  return (data ?? []).sort((a, b) => Number(a.archived) - Number(b.archived));
});

/** One project with its stages and custom fields; 404 if the user can't see it. */
export const getProjectBundle = cache(async (projectId: string) => {
  if (!isUuid(projectId)) notFound();
  const { supabase } = await requireUser();
  const [{ data: project }, { data: stages }, { data: fields }] = await Promise.all([
    supabase.from("projects").select("*").eq("id", projectId).maybeSingle(),
    supabase.from("stages").select("*").eq("project_id", projectId).order("position"),
    supabase.from("custom_fields").select("*").eq("project_id", projectId).order("position"),
  ]);
  if (!project) notFound();
  return { project, stages: stages ?? [], fields: fields ?? [] };
});

export const getSettings = cache(async () => {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("app_settings").select("*").eq("id", 1).maybeSingle();
  return data ?? { id: 1, currency: "BDT", timezone: "Asia/Dhaka", updated_at: "" };
});
