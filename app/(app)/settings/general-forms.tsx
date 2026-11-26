"use client";
import Link from "@/components/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Alert, Badge, Button, Card, Input, Select } from "@/components/ui";
import { CURRENCIES } from "@/lib/format";
import {
  createProject,
  deleteProject,
  renameProject,
  setCurrency,
  setProjectArchived,
  type Result,
} from "./actions";

function useAction() {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<Result>({});
  const run = (fn: () => Promise<Result>, after?: (r: Result) => void) =>
    start(async () => {
      const r = await fn();
      setResult(r);
      after?.(r);
    });
  return { pending, result, run, clear: () => setResult({}) };
}

function Feedback({ result }: { result: Result }) {
  if (result.error) return <Alert>{result.error}</Alert>;
  if (result.message) return <Alert tone="success">{result.message}</Alert>;
  return null;
}

export function CurrencyForm({ currency }: { currency: string }) {
  const { pending, result, run } = useAction();
  return (
    <div className="space-y-3">
      <h2 className="font-semibold">Currency</h2>
      <p className="text-sm text-muted">Used to show deal values everywhere. Changing it doesn&apos;t convert existing amounts.</p>
      <Feedback result={result} />
      <Select
        aria-label="Currency"
        className="w-40"
        defaultValue={currency}
        disabled={pending}
        onChange={(e) => run(() => setCurrency(e.target.value))}
      >
        {CURRENCIES.map((c) => (
          <option key={c} value={c}>{c}</option>
        ))}
      </Select>
    </div>
  );
}

type ProjectRow = { id: string; name: string; archived: boolean; is_demo: boolean };

export function ProjectsManager({ projects, leadCounts }: { projects: ProjectRow[]; leadCounts: Record<string, number> }) {
  const router = useRouter();
  const { pending, result, run } = useAction();
  const [newName, setNewName] = useState("");

  return (
    <div className="space-y-3">
      <Feedback result={result} />
      <Card className="divide-y divide-border">
        {projects.length === 0 ? <p className="p-5 text-sm text-muted">No projects yet. Create your first one below.</p> : null}
        {projects.map((p) => (
          <ProjectItem key={p.id} project={p} leadCount={leadCounts[p.id] ?? 0} />
        ))}
        <form
          className="flex flex-wrap gap-2 p-4"
          onSubmit={(e) => {
            e.preventDefault();
            run(
              () => createProject(newName),
              (r) => {
                if (r.id) {
                  setNewName("");
                  router.push(`/settings/projects/${r.id}`);
                }
              },
            );
          }}
        >
          <Input
            aria-label="New project name"
            placeholder="New project name, e.g. Website relaunch"
            className="min-w-0 flex-1"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            maxLength={100}
          />
          <Button type="submit" disabled={pending || !newName.trim()}>Create project</Button>
        </form>
      </Card>
    </div>
  );
}

function ProjectItem({ project, leadCount }: { project: ProjectRow; leadCount: number }) {
  const { pending, result, run } = useAction();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(project.name);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [typed, setTyped] = useState("");

  return (
    <div className="space-y-3 p-4" data-testid={`project-${project.name}`}>
      <div className="flex flex-wrap items-center gap-2">
        {editing ? (
          <form
            className="flex min-w-0 flex-1 gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              run(() => renameProject(project.id, name), (r) => !r.error && setEditing(false));
            }}
          >
            <Input aria-label="Project name" className="h-9 min-w-0 flex-1" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
            <Button size="sm" type="submit" disabled={pending}>Save</Button>
            <Button size="sm" type="button" variant="ghost" onClick={() => { setEditing(false); setName(project.name); }}>Cancel</Button>
          </form>
        ) : (
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">
              {project.name}{" "}
              {project.archived ? <Badge>Archived</Badge> : null} {project.is_demo ? <Badge tone="amber">Demo</Badge> : null}
            </p>
            <p className="text-sm text-muted">{leadCount} lead{leadCount === 1 ? "" : "s"}</p>
          </div>
        )}
        {!editing ? (
          <div className="flex flex-wrap gap-1">
            <Link href={`/settings/projects/${project.id}`} className="inline-flex h-9 items-center rounded-lg border border-border px-3 text-sm font-medium hover:bg-zinc-50">
              Stages &amp; fields
            </Link>
            <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>Rename</Button>
            <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(() => setProjectArchived(project.id, !project.archived))}>
              {project.archived ? "Unarchive" : "Archive"}
            </Button>
            <Button size="sm" variant="ghost" className="text-danger" onClick={() => setConfirmDelete((v) => !v)}>Delete</Button>
          </div>
        ) : null}
      </div>
      {result.error ? <Alert>{result.error}</Alert> : null}
      {confirmDelete ? (
        <div className="space-y-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm">
          <p>
            This permanently deletes <strong>{project.name}</strong> and its {leadCount} lead{leadCount === 1 ? "" : "s"} with all their history.
            It can&apos;t be undone. Export the leads first if you might need them. To confirm, type the project name:
          </p>
          <div className="flex flex-wrap gap-2">
            <Input aria-label="Type the project name to confirm" className="h-9 min-w-0 flex-1" value={typed} onChange={(e) => setTyped(e.target.value)} />
            <Button size="sm" variant="danger" disabled={pending || typed.trim() !== project.name} onClick={() => run(() => deleteProject(project.id))}>
              Delete forever
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
