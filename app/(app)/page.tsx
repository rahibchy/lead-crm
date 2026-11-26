import { SectionLabel } from "@/components/ui";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/data";
import { todayIn } from "@/lib/dates";
import { fetchAll } from "@/lib/paging";
import Loading from "./loading";
import { FollowUps, type FollowUpItem } from "./follow-ups";

export default function HomePage() {
  return (
    <Suspense fallback={<Loading />}>
      <Home />
    </Suspense>
  );
}

function addDays(date: string, n: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

async function Home() {
  const { supabase, profile, userId } = await requireUser();
  const settings = await getSettings();
  const today = todayIn(settings.timezone);
  type Row = { id: string; project_id: string; stage_id: string; company_name: string; contact_name: string | null; phone: string | null; next_step: string | null; next_follow_up: string | null; owner_id: string | null };
  const [leads, { data: projects }, { data: profiles }] = await Promise.all([
    fetchAll<Row>((from, to) =>
      supabase
        .from("leads")
        .select("id, project_id, stage_id, company_name, contact_name, phone, next_step, next_follow_up, owner_id")
        .not("next_follow_up", "is", null)
        .lte("next_follow_up", addDays(today, 7))
        .order("next_follow_up")
        .order("id")
        .range(from, to),
    ),
    supabase.from("projects").select("id, name, archived"),
    supabase.from("profiles").select("id, full_name, email"),
  ]);
  const stageIds = [...new Set((leads ?? []).map((l) => l.stage_id))];
  const { data: stages } = stageIds.length
    ? await supabase.from("stages").select("id, name, kind").in("id", stageIds)
    : { data: [] };
  const stage = new Map((stages ?? []).map((s) => [s.id, s]));
  const project = new Map((projects ?? []).map((p) => [p.id, p]));
  const person = new Map((profiles ?? []).map((p) => [p.id, p.full_name || p.email]));

  const items: FollowUpItem[] = (leads ?? [])
    .filter((l) => project.get(l.project_id) && !project.get(l.project_id)!.archived)
    .map((l) => ({
      id: l.id,
      projectId: l.project_id,
      projectName: project.get(l.project_id)!.name,
      company: l.company_name,
      contact: l.contact_name,
      phone: l.phone,
      nextStep: l.next_step,
      date: l.next_follow_up!,
      stage: stage.get(l.stage_id)?.name ?? "",
      stageKind: stage.get(l.stage_id)?.kind ?? "open",
      ownerId: l.owner_id,
      ownerName: l.owner_id ? person.get(l.owner_id) ?? "Former teammate" : null,
    }));

  return (
    <div className="space-y-5">
      <div>
        <SectionLabel>Today</SectionLabel>
        <h1 className="text-[26px] font-medium tracking-[-0.01em]">Hi {profile.full_name.split(" ")[0] || "there"}</h1>
        <p className="text-sm text-muted">Your follow-ups for today, {new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: settings.timezone }).format(new Date())}.</p>
      </div>
      <FollowUps items={items} today={today} meId={userId} />
    </div>
  );
}
