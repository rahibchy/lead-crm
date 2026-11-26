import "server-only";
import { cache } from "react";
import { requireUser } from "@/lib/auth";
import { getProjectBundle, getSettings } from "@/lib/data";
import { todayIn } from "@/lib/dates";
import type { Lead } from "@/lib/database.types";
import { fetchAll } from "@/lib/paging";

export type Person = { id: string; name: string; email: string; active: boolean };

/** Lead columns used by the board and list (not the long notes text). */
export const LEAD_COLUMNS =
  "id, project_id, stage_id, company_name, contact_name, email, phone, deal_value, source, tags, owner_id, next_step, next_follow_up, lost_reason, custom, board_position, created_at, updated_at, stage_changed_at";
export type LeadRow = Omit<Lead, "notes" | "created_by">;

/** Everything a project page needs: project, stages, fields, people, currency, today (Dhaka). */
export const getWorkspace = cache(async (projectId: string) => {
  const { supabase, userId, profile } = await requireUser();
  const [bundle, settings, { data: profiles }, { data: members }] = await Promise.all([
    getProjectBundle(projectId),
    getSettings(),
    supabase.from("profiles").select("id, full_name, email, role, active"),
    supabase.from("project_members").select("user_id").eq("project_id", projectId),
  ]);
  const memberIds = new Set((members ?? []).map((m) => m.user_id));
  const people: Person[] = (profiles ?? []).map((p) => ({
    id: p.id,
    name: p.full_name || p.email,
    email: p.email,
    active: p.active,
  }));
  // Who can own a lead here: active admins + active members of this project.
  const owners = people.filter((p) => {
    const prof = profiles!.find((x) => x.id === p.id)!;
    return p.active && (prof.role === "admin" || memberIds.has(p.id));
  });
  return {
    ...bundle,
    people,
    owners,
    me: { id: userId, isAdmin: profile.role === "admin" },
    currency: settings.currency,
    timezone: settings.timezone,
    today: todayIn(settings.timezone),
  };
});

export const getLeads = cache(async (projectId: string) => {
  const { supabase } = await requireUser();
  return fetchAll<LeadRow>((from, to) =>
    supabase
      .from("leads")
      .select(LEAD_COLUMNS)
      .eq("project_id", projectId)
      .order("board_position")
      .order("id")
      .range(from, to) as unknown as PromiseLike<{ data: LeadRow[] | null; error: { message: string } | null }>,
  );
});
