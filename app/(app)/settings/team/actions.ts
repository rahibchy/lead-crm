"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { friendlyError } from "@/lib/errors";

export type FormState = { error?: string; message?: string };

const BAN_FOREVER = "876000h"; // 100 years

const addSchema = z.object({
  full_name: z.string().trim().min(1, "Enter their name.").max(80),
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  password: z.string().min(8, "The temporary password needs at least 8 characters."),
  role: z.enum(["member", "admin"]),
});

/** Adds a teammate with a password the Admin chooses (no email needed). */
export async function addTeammate(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = addSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const projectIds = formData.getAll("project_ids").map(String);
  const { full_name, email, password, role } = parsed.data;

  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name },
    app_metadata: { crm_invited: true },
  });
  if (error) {
    if (/already/i.test(error.message)) return { error: "Someone with that email already has an account (see the list below)." };
    return { error: error.message };
  }

  const userId = data.user.id;
  const { error: roleError } = await admin.from("profiles").update({ role, active: true, full_name }).eq("id", userId);
  if (roleError) return { error: `Account created, but saving the role failed: ${roleError.message}` };
  if (projectIds.length) {
    const { error: pmError } = await admin
      .from("project_members")
      .insert(projectIds.map((project_id) => ({ project_id, user_id: userId })));
    if (pmError) return { error: `Account created, but adding projects failed: ${pmError.message}` };
  }
  revalidatePath("/settings/team");
  return { message: `${full_name} can now log in with ${email} and the temporary password you chose. Ask them to change it under Account.` };
}

async function assertNotLastAdmin(admin: ReturnType<typeof createAdminClient>, userId: string) {
  const { data } = await admin.from("profiles").select("id").eq("role", "admin").eq("active", true);
  const others = (data ?? []).filter((p) => p.id !== userId);
  if (others.length === 0) throw new Error("You can't remove or demote the last admin.");
}

/** Remove (active=false + ban) or restore access. Removal takes effect immediately. */
export async function setAccess(userId: string, active: boolean): Promise<FormState> {
  const { userId: me } = await requireAdmin();
  if (userId === me) return { error: "You can't remove your own access." };
  const admin = createAdminClient();
  try {
    if (!active) await assertNotLastAdmin(admin, userId);
  } catch (e) {
    return { error: (e as Error).message };
  }
  const { error: banError } = await admin.auth.admin.updateUserById(userId, {
    ban_duration: active ? "none" : BAN_FOREVER,
    app_metadata: { crm_invited: true },
  });
  if (banError) return { error: banError.message };
  const { error } = await admin.from("profiles").update({ active }).eq("id", userId);
  if (error) {
    // the database refused (e.g. last admin): don't leave them banned
    if (!active) await admin.auth.admin.updateUserById(userId, { ban_duration: "none" });
    return { error: friendlyError(error) };
  }
  revalidatePath("/settings/team");
  return { message: active ? "Access restored." : "Access removed. They are logged out on their next click." };
}

export async function setRole(userId: string, role: "admin" | "member"): Promise<FormState> {
  const { userId: me } = await requireAdmin();
  if (userId === me && role !== "admin") return { error: "You can't demote yourself." };
  const admin = createAdminClient();
  try {
    if (role === "member") await assertNotLastAdmin(admin, userId);
  } catch (e) {
    return { error: (e as Error).message };
  }
  const { error } = await admin.from("profiles").update({ role }).eq("id", userId);
  if (error) return { error: friendlyError(error) };
  revalidatePath("/settings/team");
  return { message: "Role updated." };
}

export async function resetPassword(userId: string, password: string): Promise<FormState> {
  await requireAdmin();
  if (password.length < 8) return { error: "Use at least 8 characters." };
  const admin = createAdminClient();
  const { error } = await admin.auth.admin.updateUserById(userId, { password });
  if (error) return { error: error.message };
  return { message: "Password changed. Share the new password with them privately." };
}

export async function setProjects(userId: string, projectIds: string[]): Promise<FormState> {
  const { supabase } = await requireAdmin();
  // Runs as the admin (RLS allows admins to manage memberships). Add first, then remove, so a
  // failure never leaves the person with no projects at all.
  const uuid = /^[0-9a-f-]{36}$/i;
  if (!uuid.test(userId) || !projectIds.every((id) => uuid.test(id))) return { error: "Invalid selection." };
  if (projectIds.length) {
    const { error } = await supabase
      .from("project_members")
      .upsert(projectIds.map((project_id) => ({ project_id, user_id: userId })), { ignoreDuplicates: true });
    if (error) return { error: error.message };
  }
  let del = supabase.from("project_members").delete().eq("user_id", userId);
  if (projectIds.length) del = del.not("project_id", "in", `(${projectIds.join(",")})`);
  const { error: delError } = await del;
  if (delError) return { error: delError.message };
  revalidatePath("/settings/team");
  return { message: "Projects updated." };
}

/** Runs the daily digest right now (admins only), ignoring "already sent today". */
export async function sendDigestNow(): Promise<FormState> {
  await requireAdmin();
  const { runDigest } = await import("@/lib/digest");
  let r;
  try {
    r = await runDigest({ force: true });
  } catch (e) {
    return { error: `Couldn't run the digest: ${(e as Error).message}` };
  }
  if (r.failed.length) return { error: `Sending failed: ${r.failed.map((f) => `${f.email}: ${f.error}`).join("; ")}` };
  const sent = r.sent.map((s) => `${s.email} (${s.items} follow-up${s.items === 1 ? "" : "s"})`).join(", ");
  const skipped = r.skipped.length ? ` Skipped: ${r.skipped.map((s) => `${s.email} (${s.reason})`).join(", ")}.` : "";
  return { message: sent ? `Digest sent to ${sent}.${skipped}` : `No digest sent: nobody has follow-ups due.${skipped}` };
}
