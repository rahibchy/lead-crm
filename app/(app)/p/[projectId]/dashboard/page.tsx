import { Suspense } from "react";
import { getLeads, getWorkspace } from "@/lib/workspace";
import Loading from "../../../loading";
import { DashboardView } from "./dashboard-view";

export const metadata = { title: "Dashboard" };

export default function DashboardPage({ params }: PageProps<"/p/[projectId]/dashboard">) {
  return (
    <Suspense fallback={<Loading />}>
      <DashboardLoader params={params} />
    </Suspense>
  );
}

async function DashboardLoader({ params }: { params: PageProps<"/p/[projectId]/dashboard">["params"] }) {
  const { projectId } = await params;
  const [ws, leads] = await Promise.all([getWorkspace(projectId), getLeads(projectId)]);
  return (
    <DashboardView
      projectId={projectId}
      projectName={ws.project.name}
      stages={ws.stages}
      leads={leads.map((l) => ({ stage_id: l.stage_id, deal_value: l.deal_value, owner_id: l.owner_id, lost_reason: l.lost_reason }))}
      currency={ws.currency}
      meId={ws.me.id}
    />
  );
}
