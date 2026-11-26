import { Suspense } from "react";
import Link from "@/components/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { isUuid } from "@/lib/data";
import { getLeads, getWorkspace } from "@/lib/workspace";
import Loading from "../../../../loading";
import { LeadView } from "./lead-view";

export const metadata = { title: "Lead" };

export default function LeadPage({ params }: PageProps<"/p/[projectId]/leads/[leadId]">) {
  return (
    <Suspense fallback={<Loading />}>
      <LeadLoader params={params} />
    </Suspense>
  );
}

async function LeadLoader({ params }: { params: PageProps<"/p/[projectId]/leads/[leadId]">["params"] }) {
  const { projectId, leadId } = await params;
  if (!isUuid(leadId)) notFound();
  const { supabase } = await requireUser();
  const [ws, { data: lead }, { data: activities }, leads] = await Promise.all([
    getWorkspace(projectId),
    supabase.from("leads").select("*").eq("id", leadId).eq("project_id", projectId).maybeSingle(),
    supabase.from("activities").select("*").eq("lead_id", leadId).order("created_at", { ascending: false }).limit(200),
    getLeads(projectId),
  ]);
  if (!lead) notFound();

  const sources = [...new Set(leads.map((l) => l.source).filter(Boolean) as string[])].sort();
  const tags = [...new Set(leads.flatMap((l) => l.tags))].sort();

  return (
    <div className="space-y-4">
      <Link href={`/p/${projectId}/board`} className="text-sm text-link hover:underline">← {ws.project.name}</Link>
      <LeadView
        key={lead.updated_at}
        lead={lead}
        activities={activities ?? []}
        stages={ws.stages}
        fields={ws.fields}
        owners={ws.owners}
        people={ws.people}
        currency={ws.currency}
        timezone={ws.timezone}
        today={ws.today}
        isAdmin={ws.me.isAdmin}
        sources={sources}
        tagOptions={tags}
      />
    </div>
  );
}
