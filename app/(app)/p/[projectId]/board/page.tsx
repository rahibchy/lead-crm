import { Suspense } from "react";
import { getProjectBundle } from "@/lib/data";
import { Badge } from "@/components/ui";
import Loading from "../../../loading";

export const metadata = { title: "Board" };

// Temporary board (step 3): shows the project's stages. Replaced by the drag-and-drop board in step 4.
export default function BoardPage({ params }: PageProps<"/p/[projectId]/board">) {
  return (
    <Suspense fallback={<Loading />}>
      <Board params={params} />
    </Suspense>
  );
}

async function Board({ params }: { params: PageProps<"/p/[projectId]/board">["params"] }) {
  const { projectId } = await params;
  const { project, stages } = await getProjectBundle(projectId);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">{project.name}</h1>
      <div className="flex gap-3 overflow-x-auto pb-2" data-testid="board">
        {stages.map((s) => (
          <section key={s.id} className="w-64 shrink-0 rounded-xl bg-zinc-100 p-3" data-testid="board-column">
            <h2 className="flex items-center justify-between text-sm font-semibold">
              {s.name}
              {s.kind !== "open" ? <Badge tone={s.kind === "won" ? "green" : "red"}>{s.kind === "won" ? "Won" : "Lost"}</Badge> : null}
            </h2>
          </section>
        ))}
      </div>
    </div>
  );
}
