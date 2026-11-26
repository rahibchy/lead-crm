import { Suspense } from "react";
import Link from "@/components/link";
import { requireAdmin } from "@/lib/auth";
import { getProjectBundle } from "@/lib/data";
import { Card } from "@/components/ui";
import Loading from "../../../loading";
import { FieldsEditor } from "./fields-editor";
import { StagesEditor } from "./stages-editor";

export const metadata = { title: "Stages & fields" };

export default function ProjectSettingsPage({ params }: PageProps<"/settings/projects/[projectId]">) {
  return (
    <Suspense fallback={<Loading />}>
      <ProjectSettings params={params} />
    </Suspense>
  );
}

async function ProjectSettings({ params }: { params: PageProps<"/settings/projects/[projectId]">["params"] }) {
  const { projectId } = await params;
  const { supabase } = await requireAdmin();
  const { project, stages, fields } = await getProjectBundle(projectId);
  const counts = await Promise.all(
    stages.map((s) =>
      supabase
        .from("leads")
        .select("id", { count: "exact", head: true })
        .eq("project_id", projectId)
        .eq("stage_id", s.id)
        .then((r) => [s.id, r.count ?? 0] as const),
    ),
  );

  return (
    <div className="space-y-6">
      <div>
        <Link href="/settings" className="text-sm text-link hover:underline">← All projects</Link>
        <h1 className="mt-1 text-[26px] font-medium tracking-[-0.01em]">{project.name}</h1>
        <p className="text-sm text-muted">
          Changes apply instantly to the board, lead forms and filters for this project.{" "}
          <Link href={`/p/${project.id}/board`} className="text-link hover:underline">Open board →</Link>
        </p>
      </div>
      <Card className="p-5">
        <StagesEditor projectId={project.id} stages={stages} leadCounts={Object.fromEntries(counts)} />
      </Card>
      <Card className="p-5">
        <FieldsEditor projectId={project.id} fields={fields} />
      </Card>
    </div>
  );
}
