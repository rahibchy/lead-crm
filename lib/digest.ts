import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/email";
import { followUpLabel, formatDate, todayIn } from "@/lib/dates";
import { fetchAll } from "@/lib/paging";

export type DigestReport = {
  date: string;
  sent: { email: string; items: number; id: string }[];
  skipped: { email: string; reason: string }[];
  failed: { email: string; error: string }[];
};

type Item = {
  id: string;
  project_id: string;
  company_name: string;
  next_step: string | null;
  next_follow_up: string;
  stage: string;
  project: string;
};

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function render(name: string, items: Item[], today: string, site: string) {
  const overdue = items.filter((i) => i.next_follow_up < today);
  const dueToday = items.filter((i) => i.next_follow_up === today);
  const section = (title: string, list: Item[], color: string) =>
    list.length
      ? `<h3 style="margin:24px 0 8px;font-size:15px;color:${color}">${title} (${list.length})</h3>
         <table style="width:100%;border-collapse:collapse;font-size:14px">${list
           .map(
             (i) => `<tr><td style="padding:10px 0;border-top:1px solid #eee">
               <a href="${site}/p/${i.project_id}/leads/${i.id}" style="color:#4f46e5;font-weight:600;text-decoration:none">${esc(i.company_name)}</a>
               <div style="color:#555">${esc(i.project)} · ${esc(i.stage)}${i.next_step ? ` · Next: ${esc(i.next_step)}` : ""}</div>
               <div style="color:${color};font-size:12px">${esc(followUpLabel(i.next_follow_up, today))}</div>
             </td></tr>`,
           )
           .join("")}</table>`
      : "";
  const html = `<div style="font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;max-width:560px;margin:auto;color:#18181b">
    <p>Good morning ${esc(name)},</p>
    <p>You have <strong>${items.length}</strong> follow-up${items.length === 1 ? "" : "s"} to do today (${esc(formatDate(today))}).</p>
    ${section("Overdue", overdue, "#b91c1c")}
    ${section("Due today", dueToday, "#b45309")}
    <p style="margin-top:28px"><a href="${site}" style="background:#4f46e5;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none">Open the CRM</a></p>
    <p style="color:#888;font-size:12px;margin-top:24px">Daily digest from your Leads CRM.</p></div>`;
  const line = (i: Item) => `- ${i.company_name} (${i.project}, ${i.stage}) ${followUpLabel(i.next_follow_up, today)}${i.next_step ? ` | Next: ${i.next_step}` : ""}\n  ${site}/p/${i.project_id}/leads/${i.id}`;
  const text = [
    `Good morning ${name},`,
    `You have ${items.length} follow-up(s) today (${formatDate(today)}).`,
    overdue.length ? `\nOVERDUE\n${overdue.map(line).join("\n")}` : "",
    dueToday.length ? `\nDUE TODAY\n${dueToday.map(line).join("\n")}` : "",
    `\nOpen the CRM: ${site}`,
  ].join("\n");
  return { html, text, subject: `${items.length} follow-up${items.length === 1 ? "" : "s"} due today${overdue.length ? ` (${overdue.length} overdue)` : ""}` };
}

/**
 * Emails each recipient their due + overdue follow-ups (leads they own, in projects they can
 * still access). At most one digest per person per day unless force=true.
 */
export async function runDigest({ force = false }: { force?: boolean } = {}): Promise<DigestReport> {
  const db = createAdminClient();
  const { data: settings } = await db.from("app_settings").select("timezone").eq("id", 1).maybeSingle();
  const today = todayIn(settings?.timezone || "Asia/Dhaka");
  const site = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
  const everyone = process.env.DIGEST_RECIPIENTS === "all";
  const report: DigestReport = { date: today, sent: [], skipped: [], failed: [] };

  let q = db.from("profiles").select("id, email, full_name, role").eq("active", true);
  if (!everyone) q = q.eq("role", "admin");
  const { data: people } = await q;
  if (!people?.length) return report;

  type DueLead = { id: string; project_id: string; stage_id: string; company_name: string; next_step: string | null; next_follow_up: string | null; owner_id: string | null };
  const [leads, { data: projects }, { data: members }] = await Promise.all([
    fetchAll<DueLead>((from, to) =>
      db
        .from("leads")
        .select("id, project_id, stage_id, company_name, next_step, next_follow_up, owner_id")
        .lte("next_follow_up", today)
        .in("owner_id", people.map((p) => p.id))
        .order("next_follow_up")
        .order("id")
        .range(from, to),
    ),
    db.from("projects").select("id, name, archived"),
    db.from("project_members").select("project_id, user_id"),
  ]);
  const stageIds = [...new Set((leads ?? []).map((l) => l.stage_id))];
  const { data: stages } = stageIds.length ? await db.from("stages").select("id, name").in("id", stageIds) : { data: [] };
  const stageName = new Map((stages ?? []).map((s) => [s.id, s.name]));
  const project = new Map((projects ?? []).map((p) => [p.id, p]));
  const memberOf = new Set((members ?? []).map((m) => `${m.user_id}:${m.project_id}`));

  for (const person of people) {
    const items: Item[] = (leads ?? [])
      .filter((l) => l.owner_id === person.id && l.next_follow_up)
      .filter((l) => {
        const p = project.get(l.project_id);
        return p && !p.archived && (person.role === "admin" || memberOf.has(`${person.id}:${l.project_id}`));
      })
      .map((l) => ({
        id: l.id,
        project_id: l.project_id,
        company_name: l.company_name,
        next_step: l.next_step,
        next_follow_up: l.next_follow_up!,
        stage: stageName.get(l.stage_id) ?? "",
        project: project.get(l.project_id)!.name,
      }));

    if (!items.length) {
      report.skipped.push({ email: person.email, reason: "nothing due" });
      continue;
    }

    // Claim today's digest for this person (prevents duplicates if the job runs twice).
    // `claimedNow` = this run created the record, so only this run may remove it after a failure.
    const { data: claimed } = await db
      .from("digest_log")
      .upsert({ user_id: person.id, digest_date: today, item_count: items.length }, { onConflict: "user_id,digest_date", ignoreDuplicates: true })
      .select("user_id");
    const claimedNow = Boolean(claimed?.length);
    if (!claimedNow && !force) {
      report.skipped.push({ email: person.email, reason: "already sent today" });
      continue;
    }

    try {
      const mail = render(person.full_name || person.email, items, today, site);
      const result = await sendEmail({ to: person.email, ...mail });
      if (!result.ok) throw new Error(result.error);
      report.sent.push({ email: person.email, items: items.length, id: result.id });
    } catch (e) {
      if (claimedNow) await db.from("digest_log").delete().eq("user_id", person.id).eq("digest_date", today); // allow a retry
      report.failed.push({ email: person.email, error: (e as Error).message });
    }
  }
  return report;
}
