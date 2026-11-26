import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth";
import { getSettings } from "@/lib/data";
import { Card, SectionLabel } from "@/components/ui";
import Loading from "../loading";
import { CurrencyForm, ProjectsManager } from "./general-forms";

export const metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <Suspense fallback={<Loading />}>
      <General />
    </Suspense>
  );
}

async function General() {
  const { supabase } = await requireAdmin();
  const [settings, { data: projects }] = await Promise.all([
    getSettings(),
    supabase.from("projects").select("id, name, archived, is_demo, created_at").order("created_at"),
  ]);
  const counts = await Promise.all(
    (projects ?? []).map((p) =>
      supabase.from("leads").select("id", { count: "exact", head: true }).eq("project_id", p.id).then((r) => [p.id, r.count ?? 0] as const),
    ),
  );
  const leadCounts = Object.fromEntries(counts);

  return (
    <>
      <section className="space-y-3">
        <div>
          <SectionLabel>Settings</SectionLabel>
        <h1 className="text-[26px] font-medium tracking-[-0.01em]">Projects</h1>
          <p className="text-sm text-muted">Each project has its own leads, pipeline stages and custom fields.</p>
        </div>
        <ProjectsManager projects={projects ?? []} leadCounts={leadCounts} />
      </section>
      <Card className="p-5">
        <CurrencyForm currency={settings.currency} />
      </Card>
    </>
  );
}
