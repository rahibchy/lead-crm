// End-to-end checks of login, permissions and database rules against the real Supabase project.
// Creates temporary test users/projects (emails end in @crm-test.invalid) and deletes them afterwards.
// Usage: npm run test:security
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const PUB = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const SECRET = process.env.SUPABASE_SECRET_KEY!;
if (!URL_ || !PUB || !SECRET) throw new Error("Fill in .env.local first.");

const admin = createClient(URL_, SECRET, { auth: { persistSession: false, autoRefreshToken: false } });
const run = Date.now().toString(36);
const pw = `Test-${run}-pw!`;
const results: { name: string; ok: boolean; detail: string }[] = [];
const createdUsers: string[] = [];
const createdProjects: string[] = [];

function check(name: string, ok: boolean, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
}

async function makeUser(label: string, opts: { invited: boolean; role?: "admin" | "member" }) {
  const email = `${label}-${run}@crm-test.invalid`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password: pw,
    email_confirm: true,
    user_metadata: { full_name: `Test ${label}` },
    app_metadata: opts.invited ? { crm_invited: true } : {},
  });
  if (error) throw error;
  createdUsers.push(data.user.id);
  if (opts.role) await admin.from("profiles").update({ role: opts.role }).eq("id", data.user.id);
  return { id: data.user.id, email };
}

async function login(email: string) {
  const c = createClient(URL_, PUB, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await c.auth.signInWithPassword({ email, password: pw });
  return { client: c, error };
}

async function count(c: SupabaseClient, table: string, filter?: [string, string]) {
  let q = c.from(table).select("*", { count: "exact", head: true });
  if (filter) q = q.eq(filter[0], filter[1]);
  const { count: n, error } = await q;
  return error ? -1 : (n ?? 0);
}

try {
  const { count: profiles } = await admin.from("profiles").select("*", { count: "exact", head: true });
  if (!profiles) throw new Error("Create your own admin account first (README step 'Create your login'), then run this test.");

  // --- catalog guard: nothing in `public` is ever open to logged-out visitors ---
  if (process.env.DATABASE_URL) {
    const { default: postgres } = await import("postgres");
    const db = postgres(process.env.DATABASE_URL, { max: 1, prepare: false, onnotice: () => {} });
    const noRls = await db`
      select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`;
    check("Every table has Row Level Security on", noRls.length === 0, noRls.map((r) => r.relname).join(", "));
    const anonTables = await db`
      select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind in ('r','v','m')
        and (has_table_privilege('anon', c.oid, 'select') or has_table_privilege('anon', c.oid, 'insert')
          or has_table_privilege('anon', c.oid, 'update') or has_table_privilege('anon', c.oid, 'delete'))`;
    check("No table is readable or writable by logged-out visitors", anonTables.length === 0, anonTables.map((r) => r.relname).join(", "));
    const anonFns = await db`
      select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.prorettype <> 'trigger'::regtype
        and has_function_privilege('anon', p.oid, 'execute')`;
    check("No database function is callable by logged-out visitors", anonFns.length === 0, anonFns.map((r) => r.proname).join(", "));
    await db.end();
  }

  // --- setup -------------------------------------------------------------
  const adm = await makeUser("admin", { invited: true, role: "admin" });
  const mem = await makeUser("member", { invited: true });
  const stranger = await makeUser("stranger", { invited: false }); // e.g. created in dashboard / self-signup

  const { data: pA } = await admin.from("projects").insert({ name: `Test A ${run}` }).select().single();
  const { data: pB } = await admin.from("projects").insert({ name: `Test B ${run}` }).select().single();
  createdProjects.push(pA!.id, pB!.id);
  await admin.from("project_members").insert({ project_id: pA!.id, user_id: mem.id });

  const { data: stagesA } = await admin.from("stages").select("*").eq("project_id", pA!.id).order("position");
  const { data: stagesB } = await admin.from("stages").select("*").eq("project_id", pB!.id).order("position");
  check("New project gets 5 default stages", stagesA?.length === 5 && stagesA.map((s) => s.name).join() === "Outreach,Demo,Negotiation,Onboarded,Lost");
  const st = (name: string, list = stagesA!) => list.find((s) => s.name === name)!.id;

  await admin.from("leads").insert({ project_id: pB!.id, stage_id: st("Outreach", stagesB!), company_name: "Secret B Co" });

  // --- logins ------------------------------------------------------------
  const a = await login(adm.email);
  const m = await login(mem.email);
  const s = await login(stranger.email);
  check("Admin and member can log in", !a.error && !m.error, a.error?.message ?? m.error?.message ?? "");

  // --- anon --------------------------------------------------------------
  const anon = createClient(URL_, PUB, { auth: { persistSession: false } });
  for (const t of ["profiles", "projects", "leads", "stages", "activities", "app_settings", "project_members", "custom_fields", "digest_log"]) {
    const { data, error } = await anon.from(t).select("*").limit(1);
    check(`Logged-out visitor sees nothing in ${t}`, !!error || (data?.length ?? 0) === 0, error ? "permission denied" : "0 rows");
  }

  // --- uninvited stranger ------------------------------------------------
  const { data: sp } = await s.client.from("profiles").select("*");
  check("Uninvited user sees no other people", (sp ?? []).every((p) => p.id === stranger.id), `${sp?.length ?? 0} row(s), own only`);
  check("Uninvited user sees no projects/leads", (await count(s.client, "projects")) <= 0 && (await count(s.client, "leads")) <= 0);
  const { error: sIns } = await s.client
    .from("leads")
    .insert({ project_id: pA!.id, stage_id: st("Outreach"), company_name: "Hack", owner_id: null });
  check("Uninvited user cannot add leads (blocked by row security)", !!sIns && /row-level security/i.test(sIns.message), sIns?.message ?? "");

  // --- member isolation ----------------------------------------------------
  const { data: memProjects } = await m.client.from("projects").select("id");
  check("Member sees only projects they were added to", memProjects?.length === 1 && memProjects[0].id === pA!.id);
  check("Member cannot see project B leads", (await count(m.client, "leads", ["project_id", pB!.id])) === 0);
  const { data: lead, error: addErr } = await m.client
    .from("leads")
    .insert({ project_id: pA!.id, stage_id: st("Demo"), company_name: "Acme Ltd" })
    .select()
    .single();
  check("Member adds a lead with only company + stage", !!lead && !addErr, addErr?.message ?? "");
  check("Lead owner defaults to the person who added it", lead?.owner_id === mem.id);
  const { error: crossErr } = await m.client.from("leads").insert({ project_id: pB!.id, stage_id: st("Outreach", stagesB!), company_name: "X" });
  check("Member cannot add leads to project B", !!crossErr);
  const { error: mixErr } = await m.client.from("leads").insert({ project_id: pA!.id, stage_id: st("Outreach", stagesB!), company_name: "X" });
  check("A lead's stage must belong to its project", !!mixErr);
  const { error: moveProjErr } = await m.client.from("leads").update({ project_id: pB!.id } as never).eq("id", lead!.id);
  check("Leads cannot be moved into another project", !!moveProjErr);
  const { error: stageEditErr, data: stageEdit } = await m.client.from("stages").update({ name: "Hacked" }).eq("id", st("Demo")).select();
  check("Member cannot edit stages", !!stageEditErr || (stageEdit?.length ?? 0) === 0);
  const { error: roleErr } = await m.client.from("profiles").update({ role: "admin" } as never).eq("id", mem.id);
  check("Member cannot make themselves admin", !!roleErr);
  const { error: ownerErr } = await m.client.from("leads").update({ owner_id: stranger.id }).eq("id", lead!.id);
  check("Owner must be someone with access to the project", !!ownerErr, ownerErr?.message ?? "");
  const { data: del } = await m.client.from("leads").delete().eq("id", lead!.id).select();
  check("Member cannot delete leads", (del?.length ?? 0) === 0);

  // --- stage move, lost, revive, timeline ----------------------------------
  await m.client.from("leads").update({ stage_id: st("Negotiation") }).eq("id", lead!.id);
  const { error: lostNoReason } = await m.client.from("leads").update({ stage_id: st("Lost") }).eq("id", lead!.id);
  check("Moving to Lost without a reason is blocked", !!lostNoReason, lostNoReason?.message ?? "");
  const { error: lostOk } = await m.client.from("leads").update({ stage_id: st("Lost"), lost_reason: "Budget cut" }).eq("id", lead!.id);
  check("Moving to Lost with a reason is saved", !lostOk, lostOk?.message ?? "");
  const { data: revived } = await m.client.from("leads").update({ stage_id: st("Demo") }).eq("id", lead!.id).select().single();
  check("Revive returns the lead to the chosen stage and clears the reason", revived?.stage_id === st("Demo") && revived?.lost_reason === null);
  await m.client.from("leads").update({ deal_value: 50000, tags: ["hot", " hot ", "fintech"] }).eq("id", lead!.id);
  const { error: noteErr } = await m.client.from("activities").insert({ lead_id: lead!.id, type: "note", body: "Called them" });
  check("Member can add a note", !noteErr, noteErr?.message ?? "");
  const { error: fakeErr } = await m.client
    .from("activities")
    .insert({ lead_id: lead!.id, type: "stage_change", body: "fake" });
  check("Users cannot forge timeline entries", !!fakeErr);
  const { data: tl } = await m.client.from("activities").select("type, actor_id, body, data").eq("lead_id", lead!.id).order("created_at");
  const types = (tl ?? []).map((t) => t.type).join(",");
  check("Timeline: created, stage change, lost, revived, field edit, note", types === "created,stage_change,lost,revived,field_edit,note", types);
  check("Every timeline entry records who did it", (tl ?? []).every((t) => t.actor_id === mem.id));
  const sc = (tl ?? []).find((t) => t.type === "stage_change")?.data as { from?: string; to?: string } | undefined;
  check("Stage change entry records from/to stage names", sc?.from === "Demo" && sc?.to === "Negotiation", JSON.stringify(sc));
  const lost = (tl ?? []).find((t) => t.type === "lost");
  check("Lost entry records the reason", lost?.body === "Budget cut");
  const { error: tlEdit, data: tlEditData } = await m.client.from("activities").update({ body: "x" } as never).eq("lead_id", lead!.id).select();
  check("Timeline cannot be edited", !!tlEdit || (tlEditData?.length ?? 0) === 0);

  // --- stage guards (admin) -------------------------------------------------
  const { error: delLost } = await a.client.from("stages").delete().eq("id", st("Lost"));
  check("Cannot delete the only Lost stage", !!delLost, delLost?.message ?? "");
  const { error: delUsed } = await a.client.from("stages").delete().eq("id", st("Demo"));
  check("Cannot delete a stage that still has leads", !!delUsed);
  const { error: delEmpty } = await a.client.from("stages").delete().eq("id", st("Outreach"));
  check("Admin can delete an empty stage", !delEmpty, delEmpty?.message ?? "");

  // --- removal ---------------------------------------------------------------
  await admin.auth.admin.updateUserById(mem.id, { ban_duration: "876000h" });
  await admin.from("profiles").update({ active: false }).eq("id", mem.id);
  check("Removed user's open session immediately sees no leads", (await count(m.client, "leads")) <= 0);
  const again = await login(mem.email);
  check("Removed user's next login is refused", !!again.error, again.error?.message ?? "login succeeded!");

  // --- project deletion ----------------------------------------------------
  const { data: pC, error: pCErr } = await a.client.from("projects").insert({ name: `Test C ${run}` }).select().single();
  check("Admin can create a project and read it back", !!pC && !pCErr, pCErr?.message ?? "");
  if (pC) createdProjects.push(pC.id);
  const { error: projDel } = await a.client.from("projects").delete().in("id", createdProjects);
  check("Admin can delete several whole projects at once (with stages, leads, history)", !projDel, projDel?.message ?? "");
} catch (e) {
  check("Test run crashed", false, (e as Error).message);
} finally {
  for (const id of createdProjects) await admin.from("projects").delete().eq("id", id);
  for (const id of createdUsers) await admin.auth.admin.deleteUser(id);
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed. Test data removed.`);
  process.exitCode = failed ? 1 : 0;
}
