"use client";
import Link from "@/components/link";
import { useRouter } from "next/navigation";
import { memo, useMemo, useState } from "react";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { createClient } from "@/lib/supabase/client";
import { friendlyError } from "@/lib/errors";
import { formatMoney } from "@/lib/format";
import type { Stage } from "@/lib/database.types";
import type { LeadRow, Person } from "@/lib/workspace";
import { Alert, Badge, Input, Stamp, cn } from "@/components/ui";
import { Avatar, FollowUpBadge } from "@/components/lead-bits";
import { LostReasonDialog } from "@/components/lost-reason-dialog";

type Props = {
  projectId: string;
  stages: Stage[];
  leads: LeadRow[];
  people: Person[];
  currency: string;
  today: string;
  meId: string;
};

type PendingLost = { lead: LeadRow; stage: Stage; position: number };

/** Position between two neighbours so a card can be placed anywhere without renumbering. */
function positionAt(column: LeadRow[], index: number) {
  const prev = column[index - 1]?.board_position;
  const next = column[index]?.board_position;
  if (prev === undefined && next === undefined) return 0;
  if (prev === undefined) return next! - 1;
  if (next === undefined) return prev + 1;
  return (prev + next) / 2;
}

export function Board({ projectId, stages, leads: serverLeads, people, currency, today, meId }: Props) {
  const router = useRouter();
  const [leads, setLeads] = useState(serverLeads);
  const [prevServer, setPrevServer] = useState(serverLeads);
  if (prevServer !== serverLeads) {
    // Fresh data from the server (e.g. after quick-add): take it.
    setPrevServer(serverLeads);
    setLeads(serverLeads);
  }
  const [activeId, setActiveId] = useState<string | null>(null);
  const [pendingLost, setPendingLost] = useState<PendingLost | null>(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [mine, setMine] = useState(false);

  const names = useMemo(() => new Map(people.map((p) => [p.id, p.name])), [people]);
  const stageById = useMemo(() => new Map(stages.map((s) => [s.id, s])), [stages]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leads.filter(
      (l) =>
        (!mine || l.owner_id === meId) &&
        (!q || [l.company_name, l.contact_name, l.email, l.phone].some((v) => v?.toLowerCase().includes(q))),
    );
  }, [leads, search, mine, meId]);

  const columns = useMemo(() => {
    const map = new Map<string, LeadRow[]>(stages.map((s) => [s.id, []]));
    for (const l of visible) map.get(l.stage_id)?.push(l);
    for (const list of map.values()) list.sort((a, b) => a.board_position - b.board_position);
    return map;
  }, [stages, visible]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  async function persist(lead: LeadRow, stageId: string, position: number, lostReason?: string) {
    const before = leads;
    setError("");
    setLeads((ls) =>
      ls.map((l) =>
        l.id === lead.id
          ? { ...l, stage_id: stageId, board_position: position, lost_reason: lostReason ?? (stageById.get(stageId)?.kind === "lost" ? l.lost_reason : null) }
          : l,
      ),
    );
    const patch: { stage_id: string; board_position: number; lost_reason?: string } = { stage_id: stageId, board_position: position };
    if (lostReason) patch.lost_reason = lostReason;
    // Only if the lead is still in the stage this screen shows: an old board must not undo a colleague's move.
    const { data, error: err } = await createClient()
      .from("leads")
      .update(patch)
      .eq("id", lead.id)
      .eq("stage_id", lead.stage_id)
      .select("id, next_follow_up");
    if (err) {
      setLeads(before);
      setError(friendlyError(err, "Couldn't move the lead. Please try again."));
    } else if (!data.length) {
      setLeads(before);
      setError(`Someone else moved or deleted ${lead.company_name}. The board has been refreshed.`);
      router.refresh();
    } else {
      // the database clears the date when a lead moves to Lost
      setLeads((ls) => ls.map((l) => (l.id === lead.id ? { ...l, next_follow_up: data[0].next_follow_up } : l)));
    }
  }

  /** Move a lead to a stage at a given index (asks for a reason when entering Lost). */
  function moveLead(lead: LeadRow, stageId: string, index: number) {
    const target = stageById.get(stageId);
    if (!target) return;
    const column = (columns.get(stageId) ?? []).filter((l) => l.id !== lead.id);
    const position = positionAt(column, Math.max(0, Math.min(index, column.length)));
    const from = stageById.get(lead.stage_id);
    if (target.kind === "lost" && from?.kind !== "lost") {
      setPendingLost({ lead, stage: target, position });
      return;
    }
    if (stageId === lead.stage_id && position === lead.board_position) return;
    void persist(lead, stageId, position);
  }

  function onDragEnd(e: DragEndEvent) {
    setActiveId(null);
    const lead = leads.find((l) => l.id === e.active.id);
    const overId = e.over?.id as string | undefined;
    if (!lead || !overId) return;
    if (overId.startsWith("col:")) {
      const stageId = overId.slice(4);
      const column = (columns.get(stageId) ?? []).filter((l) => l.id !== lead.id);
      return moveLead(lead, stageId, column.length);
    }
    const overLead = leads.find((l) => l.id === overId);
    if (!overLead || overLead.id === lead.id) return;
    const column = columns.get(overLead.stage_id) ?? [];
    let index = column.findIndex((l) => l.id === overLead.id);
    // Moving down within the same column: land after the card we're over.
    if (overLead.stage_id === lead.stage_id && column.findIndex((l) => l.id === lead.id) < index) index += 1;
    const without = column.filter((l) => l.id !== lead.id);
    moveLead(lead, overLead.stage_id, Math.min(index, without.length));
  }

  const active = activeId ? leads.find((l) => l.id === activeId) : null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          aria-label="Search this board"
          placeholder="Search company, contact, email…"
          className="h-10 min-w-0 flex-1 sm:max-w-xs"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <label className="flex h-10 items-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-fern" checked={mine} onChange={(e) => setMine(e.target.checked)} />
          My leads
        </label>
        <p className="hidden text-xs text-muted md:block">Drag cards between stages. Click a card to open it.</p>
      </div>
      {error ? <Alert>{error}</Alert> : null}

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={(e: DragStartEvent) => setActiveId(String(e.active.id))}
        onDragCancel={() => setActiveId(null)}
        onDragEnd={onDragEnd}
      >
        <div
          className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-4 md:snap-none"
          data-testid="board"
        >
          {stages.map((s) => {
            const list = columns.get(s.id) ?? [];
            const total = list.reduce((sum, l) => sum + (l.deal_value ?? 0), 0);
            return (
              <Column key={s.id} stage={s} count={list.length} total={total ? formatMoney(total, currency, { compact: true }) : ""}>
                <SortableContext items={list.map((l) => l.id)} strategy={verticalListSortingStrategy}>
                  {list.map((l) => (
                    <SortableCard
                      key={l.id}
                      lead={l}
                      projectId={projectId}
                      ownerName={l.owner_id ? names.get(l.owner_id) ?? "Former teammate" : null}
                      currency={currency}
                      today={today}
                      stages={stages}
                      onStageSelect={(stageId) => moveLead(l, stageId, 0)}
                    />
                  ))}
                </SortableContext>
              </Column>
            );
          })}
        </div>
        <DragOverlay dropAnimation={null}>
          {active ? (
            <CardBody
              lead={active}
              ownerName={active.owner_id ? names.get(active.owner_id) ?? null : null}
              currency={currency}
              today={today}
              className="rotate-2 shadow-xl"
            />
          ) : null}
        </DragOverlay>
      </DndContext>

      <LostReasonDialog
        open={Boolean(pendingLost)}
        company={pendingLost?.lead.company_name ?? ""}
        stageName={pendingLost?.stage.name ?? "Lost"}
        onCancel={() => setPendingLost(null)}
        onConfirm={(reason) => {
          if (pendingLost) void persist(pendingLost.lead, pendingLost.stage.id, pendingLost.position, reason);
          setPendingLost(null);
        }}
      />
    </div>
  );
}

function Column({ stage, count, total, children }: { stage: Stage; count: number; total: string; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: `col:${stage.id}` });
  return (
    <section
      ref={setNodeRef}
      data-testid="board-column"
      data-stage={stage.name}
      className={cn(
        "flex w-[82vw] max-w-80 shrink-0 snap-start flex-col rounded-xl bg-ash p-2 transition-colors sm:w-72",
        isOver && "bg-indigo-50 ring-1 ring-fern/40",
      )}
    >
      <header className="flex items-center justify-between gap-2 px-1.5 pb-2 pt-1">
        <h2 className="truncate text-sm font-semibold">
          {stage.name} <span className="font-normal text-muted">{count}</span>
        </h2>
        <div className="flex items-center gap-1.5">
          {total ? <span className="text-xs text-muted">{total}</span> : null}
          {stage.kind !== "open" ? <Stamp tone={stage.kind === "won" ? "fern" : "clay"}>{stage.kind === "won" ? "Won" : "Lost"}</Stamp> : null}
        </div>
      </header>
      <div className="flex min-h-24 flex-1 flex-col gap-2">{children}</div>
    </section>
  );
}

const SortableCard = memo(function SortableCard({
  lead,
  projectId,
  ownerName,
  currency,
  today,
  stages,
  onStageSelect,
}: {
  lead: LeadRow;
  projectId: string;
  ownerName: string | null;
  currency: string;
  today: string;
  stages: Stage[];
  onStageSelect: (stageId: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: lead.id });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(isDragging && "opacity-40")}
      data-testid="lead-card"
      data-company={lead.company_name}
    >
      <div {...attributes} {...listeners} className="touch-manipulation">
        <Link href={`/p/${projectId}/leads/${lead.id}`} className="block" draggable={false}>
          <CardBody lead={lead} ownerName={ownerName} currency={currency} today={today} />
        </Link>
      </div>
      {/* Phones: change stage without dragging */}
      <select
        aria-label={`Stage for ${lead.company_name}`}
        className="mt-1 h-9 w-full rounded-lg border border-border bg-surface px-2 text-sm md:hidden"
        value={lead.stage_id}
        onChange={(e) => onStageSelect(e.target.value)}
      >
        {stages.map((s) => (
          <option key={s.id} value={s.id}>Move to: {s.name}</option>
        ))}
      </select>
    </div>
  );
});

function CardBody({
  lead,
  ownerName,
  currency,
  today,
  className,
}: {
  lead: LeadRow;
  ownerName: string | null;
  currency: string;
  today: string;
  className?: string;
}) {
  return (
    <article className={cn("hairline rounded-lg bg-surface p-3 hover:shadow-[0_5px_6px_-4px_rgba(9,53,46,0.08),inset_0_0_0_0.5px_#9aa6a4]", className)}>
      <div className="flex items-start justify-between gap-2">
        <h3 className="min-w-0 break-words text-sm font-semibold leading-snug">{lead.company_name}</h3>
        {ownerName ? <Avatar name={ownerName} /> : null}
      </div>
      {lead.contact_name ? <p className="mt-0.5 truncate text-xs text-muted">{lead.contact_name}</p> : null}
      {lead.next_step ? <p className="mt-1 line-clamp-2 text-xs">→ {lead.next_step}</p> : null}
      {lead.lost_reason ? <p className="mt-1 line-clamp-2 text-xs text-red-700">Lost: {lead.lost_reason}</p> : null}
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {lead.deal_value ? <span className="text-xs font-medium">{formatMoney(lead.deal_value, currency)}</span> : null}
        <FollowUpBadge date={lead.next_follow_up} today={today} />
        {lead.tags.slice(0, 3).map((t) => (
          <Badge key={t} tone="brand">{t}</Badge>
        ))}
      </div>
    </article>
  );
}
