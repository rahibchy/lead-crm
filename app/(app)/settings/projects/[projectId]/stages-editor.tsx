"use client";
import { useState, useTransition } from "react";
import type { Stage, StageKind } from "@/lib/database.types";
import { Alert, Badge, Button, Input, Select } from "@/components/ui";
import { DownIcon, TrashIcon, UpIcon } from "@/components/icons";
import { addStage, deleteStage, renameStage, reorderStages, type Result } from "../../actions";

const KIND_LABEL: Record<StageKind, string> = { open: "In progress", won: "Won", lost: "Lost" };
const KIND_TONE = { open: "neutral", won: "green", lost: "red" } as const;

export function StagesEditor({ projectId, stages, leadCounts }: { projectId: string; stages: Stage[]; leadCounts: Record<string, number> }) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<Result>({});
  const [order, setOrder] = useState(stages);
  const [newName, setNewName] = useState("");
  const [newKind, setNewKind] = useState<StageKind>("open");

  // Keep local order in sync when the server sends fresh data (after add/delete/rename).
  const [prev, setPrev] = useState(stages);
  if (prev !== stages) {
    setPrev(stages);
    setOrder(stages);
  }

  const run = (fn: () => Promise<Result>, after?: (r: Result) => void) =>
    start(async () => {
      const r = await fn();
      setResult(r);
      after?.(r);
    });

  const move = (index: number, delta: number) => {
    const next = [...order];
    const [item] = next.splice(index, 1);
    next.splice(index + delta, 0, item);
    setOrder(next);
    run(() => reorderStages(projectId, next.map((s) => s.id)));
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-semibold">Pipeline stages</h2>
        <p className="text-sm text-muted">
          Rename, reorder, add or delete. &quot;Won&quot; and &quot;Lost&quot; stages drive the win rate; moving a lead to Lost asks for a reason.
        </p>
      </div>
      {result.error ? <Alert>{result.error}</Alert> : null}

      <ol className="divide-y divide-border rounded-lg border border-border">
        {order.map((s, i) => (
          <StageRow
            key={s.id}
            stage={s}
            stages={order}
            leadCount={leadCounts[s.id] ?? 0}
            first={i === 0}
            last={i === order.length - 1}
            pending={pending}
            onMove={(d) => move(i, d)}
            onRename={(name) => run(() => renameStage(projectId, s.id, name))}
            onDelete={(moveTo) => run(() => deleteStage(projectId, s.id, moveTo))}
          />
        ))}
      </ol>

      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          run(() => addStage(projectId, newName, newKind), (r) => !r.error && setNewName(""));
        }}
      >
        <Input
          aria-label="New stage name"
          placeholder="New stage, e.g. Proposal sent"
          className="min-w-0 flex-1 basis-full sm:basis-0"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          maxLength={50}
        />
        <Select aria-label="New stage type" className="w-36" value={newKind} onChange={(e) => setNewKind(e.target.value as StageKind)}>
          <option value="open">In progress</option>
          <option value="won">Won</option>
          <option value="lost">Lost</option>
        </Select>
        <Button type="submit" disabled={pending || !newName.trim()}>Add stage</Button>
      </form>
    </div>
  );
}

function StageRow({
  stage,
  stages,
  leadCount,
  first,
  last,
  pending,
  onMove,
  onRename,
  onDelete,
}: {
  stage: Stage;
  stages: Stage[];
  leadCount: number;
  first: boolean;
  last: boolean;
  pending: boolean;
  onMove: (delta: number) => void;
  onRename: (name: string) => void;
  onDelete: (moveTo: string | null) => void;
}) {
  const [name, setName] = useState(stage.name);
  const [deleting, setDeleting] = useState(false);
  // Leads can't be bulk-moved into Lost (each needs its own reason) unless they're already Lost.
  const targets = stages.filter((t) => t.id !== stage.id && (t.kind !== "lost" || stage.kind === "lost"));
  const [moveTo, setMoveTo] = useState(targets[0]?.id ?? "");

  const save = () => {
    if (name.trim() && name.trim() !== stage.name) onRename(name);
    else setName(stage.name);
  };

  return (
    <li className="space-y-2 p-2 sm:p-3" data-testid={`stage-${stage.name}`}>
      <div className="flex items-center gap-1.5">
        <div className="flex flex-col">
          <button type="button" aria-label={`Move ${stage.name} up`} disabled={first || pending} onClick={() => onMove(-1)} className="rounded p-0.5 text-muted hover:bg-zinc-100 disabled:opacity-30">
            <UpIcon width={16} height={16} />
          </button>
          <button type="button" aria-label={`Move ${stage.name} down`} disabled={last || pending} onClick={() => onMove(1)} className="rounded p-0.5 text-muted hover:bg-zinc-100 disabled:opacity-30">
            <DownIcon width={16} height={16} />
          </button>
        </div>
        <Input
          aria-label={`Stage name: ${stage.name}`}
          className="h-10 min-w-0 flex-1"
          value={name}
          maxLength={50}
          onChange={(e) => setName(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => {
            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            if (e.key === "Escape") setName(stage.name);
          }}
        />
        <Badge tone={KIND_TONE[stage.kind]}>{KIND_LABEL[stage.kind]}</Badge>
        <span className="hidden w-16 text-right text-xs text-muted sm:inline">{leadCount} lead{leadCount === 1 ? "" : "s"}</span>
        <button
          type="button"
          aria-label={`Delete ${stage.name}`}
          onClick={() => setDeleting((v) => !v)}
          className="rounded-md p-2 text-muted hover:bg-red-50 hover:text-danger"
        >
          <TrashIcon width={18} height={18} />
        </button>
      </div>
      {deleting ? (
        <div className="ml-7 space-y-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm">
          {leadCount > 0 ? (
            targets.length ? (
              <>
                <p>
                  <strong>{stage.name}</strong> has {leadCount} lead{leadCount === 1 ? "" : "s"}. Move them to:
                </p>
                <Select aria-label="Move leads to" className="h-9 bg-white" value={moveTo} onChange={(e) => setMoveTo(e.target.value)}>
                  {targets.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </Select>
              </>
            ) : (
              <p>Add another stage first so its leads have somewhere to go.</p>
            )
          ) : (
            <p>Delete the empty stage <strong>{stage.name}</strong>?</p>
          )}
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="danger"
              disabled={pending || (leadCount > 0 && !moveTo)}
              onClick={() => onDelete(leadCount > 0 ? moveTo : null)}
            >
              {leadCount > 0 ? "Move leads and delete" : "Delete stage"}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setDeleting(false)}>Cancel</Button>
          </div>
        </div>
      ) : null}
    </li>
  );
}
