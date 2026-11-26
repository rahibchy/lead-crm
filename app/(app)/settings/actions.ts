"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { CURRENCIES, slugKey } from "@/lib/format";
import type { FieldType, StageKind } from "@/lib/database.types";

export type Result = { error?: string; message?: string; id?: string };

/** Turn database errors into plain sentences (our own messages start with "CRM: "). */
function friendly(err: { message: string } | null, fallback = "Something went wrong. Please try again."): string {
  if (!err) return fallback;
  if (err.message.startsWith("CRM: ")) return err.message.slice(5).replace(/^./, (c) => c.toUpperCase()) + ".";
  if (/duplicate key/i.test(err.message)) return "That name is already used in this project.";
  if (/violates check constraint/i.test(err.message)) return "Please check the value you entered.";
  return fallback;
}

function refresh(projectId?: string) {
  revalidatePath("/", "layout");
  if (projectId) revalidatePath(`/settings/projects/${projectId}`);
}

// ---------------------------------------------------------------- general

export async function setCurrency(currency: string): Promise<Result> {
  const { supabase } = await requireAdmin();
  if (!(CURRENCIES as readonly string[]).includes(currency)) return { error: "Pick a currency from the list." };
  const { error } = await supabase.from("app_settings").update({ currency, updated_at: new Date().toISOString() }).eq("id", 1);
  if (error) return { error: friendly(error) };
  refresh();
  return { message: `Currency set to ${currency}.` };
}

// ---------------------------------------------------------------- projects

const name = (max: number) => z.string().trim().min(1, "Enter a name.").max(max, `Keep it under ${max} characters.`);

export async function createProject(projectName: string): Promise<Result> {
  const { supabase } = await requireAdmin();
  const parsed = name(100).safeParse(projectName);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { data, error } = await supabase.from("projects").insert({ name: parsed.data }).select("id").single();
  if (error) return { error: friendly(error) };
  refresh();
  return { message: `Project "${parsed.data}" created with the default pipeline.`, id: data.id };
}

export async function renameProject(id: string, projectName: string): Promise<Result> {
  const { supabase } = await requireAdmin();
  const parsed = name(100).safeParse(projectName);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { error } = await supabase.from("projects").update({ name: parsed.data }).eq("id", id);
  if (error) return { error: friendly(error) };
  refresh(id);
  return { message: "Project renamed." };
}

export async function setProjectArchived(id: string, archived: boolean): Promise<Result> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from("projects").update({ archived }).eq("id", id);
  if (error) return { error: friendly(error) };
  refresh(id);
  return { message: archived ? "Project archived. Its leads are kept; unarchive any time." : "Project restored." };
}

export async function deleteProject(id: string): Promise<Result> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from("projects").delete().eq("id", id);
  if (error) return { error: friendly(error) };
  refresh();
  return { message: "Project and all its leads deleted." };
}

// ---------------------------------------------------------------- stages

export async function renameStage(projectId: string, stageId: string, stageName: string): Promise<Result> {
  const { supabase } = await requireAdmin();
  const parsed = name(50).safeParse(stageName);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { error } = await supabase.from("stages").update({ name: parsed.data }).eq("id", stageId).eq("project_id", projectId);
  if (error) return { error: friendly(error) };
  refresh(projectId);
  return { message: "Stage renamed." };
}

export async function reorderStages(projectId: string, ids: string[]): Promise<Result> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.rpc("reorder_stages", { p_project: projectId, p_ids: ids });
  if (error) return { error: friendly(error) };
  refresh(projectId);
  return {};
}

export async function addStage(projectId: string, stageName: string, kind: StageKind): Promise<Result> {
  const { supabase } = await requireAdmin();
  const parsed = name(50).safeParse(stageName);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (!["open", "won", "lost"].includes(kind)) return { error: "Pick a stage type." };

  const { data: existing } = await supabase.from("stages").select("id, kind").eq("project_id", projectId).order("position");
  const { data, error } = await supabase
    .from("stages")
    .insert({ project_id: projectId, name: parsed.data, kind, position: 999 })
    .select("id")
    .single();
  if (error) return { error: friendly(error) };

  // New "open" stages go after the other open stages (before Won/Lost); Won/Lost go at the end.
  const list = existing ?? [];
  const open = list.filter((s) => s.kind === "open").map((s) => s.id);
  const closed = list.filter((s) => s.kind !== "open").map((s) => s.id);
  const order = kind === "open" ? [...open, data.id, ...closed] : [...open, ...closed, data.id];
  await supabase.rpc("reorder_stages", { p_project: projectId, p_ids: order });
  refresh(projectId);
  return { message: `Stage "${parsed.data}" added.` };
}

export async function deleteStage(projectId: string, stageId: string, moveTo: string | null): Promise<Result> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.rpc("delete_stage", { p_stage: stageId, p_move_to: moveTo });
  if (error) return { error: friendly(error) };
  refresh(projectId);
  return { message: "Stage deleted." };
}

// ---------------------------------------------------------------- custom fields

const TYPES: FieldType[] = ["text", "number", "date", "dropdown"];

function cleanOptions(raw: string) {
  return Array.from(new Set(raw.split(/[\n,]/).map((o) => o.trim()).filter(Boolean))).slice(0, 100);
}

export async function addField(projectId: string, label: string, type: FieldType, optionsRaw: string): Promise<Result> {
  const { supabase } = await requireAdmin();
  const parsed = name(60).safeParse(label);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (!TYPES.includes(type)) return { error: "Pick a field type." };
  const options = type === "dropdown" ? cleanOptions(optionsRaw) : [];
  if (type === "dropdown" && options.length === 0) return { error: "Add at least one choice for the dropdown." };

  const { data: existing } = await supabase.from("custom_fields").select("key, position").eq("project_id", projectId);
  const taken = new Set((existing ?? []).map((f) => f.key));
  const base = slugKey(parsed.data);
  let key = base;
  for (let i = 2; taken.has(key); i++) key = `${base}_${i}`;
  const position = Math.max(-1, ...(existing ?? []).map((f) => f.position)) + 1;

  const { error } = await supabase
    .from("custom_fields")
    .insert({ project_id: projectId, key, label: parsed.data, type, options, position });
  if (error) return { error: friendly(error) };
  refresh(projectId);
  return { message: `Field "${parsed.data}" added. It now appears on every lead in this project.` };
}

export async function updateField(projectId: string, fieldId: string, label: string, optionsRaw: string | null): Promise<Result> {
  const { supabase } = await requireAdmin();
  const parsed = name(60).safeParse(label);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const patch: { label: string; options?: string[] } = { label: parsed.data };
  if (optionsRaw !== null) {
    patch.options = cleanOptions(optionsRaw);
    if (!patch.options.length) return { error: "A dropdown needs at least one choice." };
  }
  const { error } = await supabase.from("custom_fields").update(patch).eq("id", fieldId).eq("project_id", projectId);
  if (error) return { error: friendly(error) };
  refresh(projectId);
  return { message: "Field saved." };
}

export async function reorderFields(projectId: string, ids: string[]): Promise<Result> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.rpc("reorder_custom_fields", { p_project: projectId, p_ids: ids });
  if (error) return { error: friendly(error) };
  refresh(projectId);
  return {};
}

export async function deleteField(projectId: string, fieldId: string): Promise<Result> {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from("custom_fields").delete().eq("id", fieldId).eq("project_id", projectId);
  if (error) return { error: friendly(error) };
  refresh(projectId);
  return { message: "Field removed from the lead form." };
}
