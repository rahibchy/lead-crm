import { SectionLabel } from "@/components/ui";
import { Suspense } from "react";
import Link from "@/components/link";
import { getLeads, getWorkspace } from "@/lib/workspace";
import { Board } from "@/components/board/board";
import Loading from "../../../loading";

export const metadata = { title: "Board" };

export default function BoardPage({ params }: PageProps<"/p/[projectId]/board">) {
  return (
    <Suspense fallback={<Loading />}>
      <BoardLoader params={params} />
    </Suspense>
  );
}

async function BoardLoader({ params }: { params: PageProps<"/p/[projectId]/board">["params"] }) {
  const { projectId } = await params;
  const [ws, leads] = await Promise.all([getWorkspace(projectId), getLeads(projectId)]);
  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <div className="min-w-0"><SectionLabel>Pipeline</SectionLabel><h1 className="truncate text-[26px] font-medium tracking-[-0.01em]">{ws.project.name}</h1></div>
        <Link href={`/p/${projectId}/leads`} className="shrink-0 text-sm text-link hover:underline">List view →</Link>
      </div>
      {leads.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted">
          No leads yet. Tap <strong>+ Lead</strong> to add your first one.
        </p>
      ) : null}
      <Board
        projectId={projectId}
        stages={ws.stages}
        leads={leads}
        people={ws.people}
        currency={ws.currency}
        today={ws.today}
        meId={ws.me.id}
      />
    </div>
  );
}
