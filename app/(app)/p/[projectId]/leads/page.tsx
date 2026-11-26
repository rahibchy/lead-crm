import { Suspense } from "react";
import { getLeads, getWorkspace } from "@/lib/workspace";
import Loading from "../../../loading";
import { LeadsList } from "./leads-list";

export const metadata = { title: "Leads" };

export default function LeadsPage({ params }: PageProps<"/p/[projectId]/leads">) {
  return (
    <Suspense fallback={<Loading />}>
      <LeadsLoader params={params} />
    </Suspense>
  );
}

async function LeadsLoader({ params }: { params: PageProps<"/p/[projectId]/leads">["params"] }) {
  const { projectId } = await params;
  const [ws, leads] = await Promise.all([getWorkspace(projectId), getLeads(projectId)]);
  return (
    <LeadsList
      projectId={projectId}
      projectName={ws.project.name}
      leads={leads}
      stages={ws.stages}
      fields={ws.fields}
      people={ws.people}
      owners={ws.owners}
      currency={ws.currency}
      today={ws.today}
      timezone={ws.timezone}
      meId={ws.me.id}
    />
  );
}
