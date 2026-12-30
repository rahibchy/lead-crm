import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/email";
import { todayIn } from "@/lib/dates";
import { renderDigest, type DigestItem } from "@/lib/digest-email";
import { fetchAll } from "@/lib/paging";

export type DigestReport = {
  date: string;
  sent: { email: string; items: number; id: string }[];
  skipped: { email: string; reason: string }[];
  failed: { email: string; error: string }[];
};

type Item = DigestItem;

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
  const { data: people, error: peopleError } = await q;
  // A failed read must not be reported as "nothing due".
  if (peopleError) throw new Error(peopleError.message);
  if (!people?.length) return report;

  type DueLead = { id: string; project_id: string; stage_id: string; company_name: string; next_step: string | null; next_follow_up: string | null; owner_id: string | null };
  const [leads, { data: projects, error: projectsError }, { data: members, error: membersError }] = await Promise.all([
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
  const readError = projectsError ?? membersError;
  if (readError) throw new Error(readError.message);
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

    // Already emailed today? (The 08:10 retry run skips people the 08:00 run reached.)
    if (!force) {
      const { data: done } = await db
        .from("digest_log")
        .select("user_id")
        .eq("user_id", person.id)
        .eq("digest_date", today)
        .maybeSingle();
      if (done) {
        report.skipped.push({ email: person.email, reason: "already sent today" });
        continue;
      }
    }

    // Record the send only AFTER it succeeded: if the run is cut off (e.g. Cloudflare's CPU limit)
    // before or during sending, the 08:10 retry still emails this person. A cut-off between sending
    // and recording could cause a duplicate, which is far better than a missed digest.
    try {
      const mail = renderDigest(person.full_name || person.email, items, today, site);
      const result = await sendEmail({ to: person.email, ...mail });
      if (!result.ok) throw new Error(result.error);
      report.sent.push({ email: person.email, items: items.length, id: result.id });
      await db.from("digest_log").upsert({ user_id: person.id, digest_date: today, item_count: items.length, sent_at: new Date().toISOString() });
    } catch (e) {
      report.failed.push({ email: person.email, error: (e as Error).message });
    }
  }
  return report;
}
