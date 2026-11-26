import { Suspense } from "react";
import Link from "@/components/link";
import { getWorkspace } from "@/lib/workspace";
import Loading from "../../../loading";
import { ImportWizard } from "./import-wizard";

export const metadata = { title: "Import leads" };

export default function ImportPage({ params }: PageProps<"/p/[projectId]/import">) {
  return (
    <Suspense fallback={<Loading />}>
      <ImportLoader params={params} />
    </Suspense>
  );
}

async function ImportLoader({ params }: { params: PageProps<"/p/[projectId]/import">["params"] }) {
  const { projectId } = await params;
  const ws = await getWorkspace(projectId);
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div>
        <Link href={`/p/${projectId}/leads`} className="text-sm text-link hover:underline">← Leads</Link>
        <h1 className="mt-1 text-[26px] font-medium tracking-[-0.01em]">Import leads into {ws.project.name}</h1>
        <p className="text-sm text-muted">Upload a CSV or Excel file (.csv, .xlsx, .xls). The first row must contain column names.</p>
      </div>
      <ImportWizard projectId={projectId} stages={ws.stages} fields={ws.fields} owners={ws.owners} meId={ws.me.id} />
    </div>
  );
}
