"use client";
import Link from "@/components/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import { friendlyError } from "@/lib/errors";
import type { StageKind } from "@/lib/database.types";
import { Alert, Badge, Button, Card, Input, cn } from "@/components/ui";
import { FollowUpBadge } from "@/components/lead-bits";

export type FollowUpItem = {
  id: string;
  projectId: string;
  projectName: string;
  company: string;
  contact: string | null;
  phone: string | null;
  nextStep: string | null;
  date: string;
  stage: string;
  stageKind: StageKind;
  ownerId: string | null;
  ownerName: string | null;
};

function addDays(date: string, n: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function FollowUps({ items, today, meId }: { items: FollowUpItem[]; today: string; meId: string }) {
  const [scope, setScope] = useState<"mine" | "all">("mine");
  const visible = scope === "mine" ? items.filter((i) => i.ownerId === meId) : items;
  const overdue = visible.filter((i) => i.date < today);
  const dueToday = visible.filter((i) => i.date === today);
  const upcoming = visible.filter((i) => i.date > today);

  return (
    <div className="space-y-4" data-testid="follow-ups">
      <div className="inline-flex rounded-lg border border-border bg-surface p-1 text-sm" role="tablist">
        {(["mine", "all"] as const).map((s) => (
          <button
            key={s}
            role="tab"
            aria-selected={scope === s}
            onClick={() => setScope(s)}
            className={cn("rounded-md px-3 py-1.5", scope === s ? "bg-brand text-foreground" : "text-muted hover:text-foreground")}
          >
            {s === "mine" ? "My follow-ups" : "Everyone's"}
          </button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Overdue" tone="red" items={overdue} today={today} empty="Nothing overdue. Nice." testId="overdue" />
        <Section title="Today" tone="amber" items={dueToday} today={today} empty="Nothing due today." testId="today" />
      </div>
      {upcoming.length ? <Section title="Next 7 days" tone="neutral" items={upcoming} today={today} empty="" testId="upcoming" /> : null}
    </div>
  );
}

function Section({
  title,
  tone,
  items,
  today,
  empty,
  testId,
}: {
  title: string;
  tone: "red" | "amber" | "neutral";
  items: FollowUpItem[];
  today: string;
  empty: string;
  testId: string;
}) {
  return (
    <Card className="p-4" data-testid={`section-${testId}`}>
      <h2 className="mb-2 flex items-center gap-2 font-semibold">
        {title} <Badge tone={tone}>{items.length}</Badge>
      </h2>
      {items.length === 0 ? <p className="py-2 text-sm text-muted">{empty}</p> : null}
      <ul className="divide-y divide-border">
        {items.map((i) => (
          <Row key={i.id} item={i} today={today} />
        ))}
      </ul>
    </Card>
  );
}

function Row({ item, today }: { item: FollowUpItem; today: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [picking, setPicking] = useState(false);

  const reschedule = (date: string | null) =>
    start(async () => {
      setError("");
      const { error: err } = await createClient().from("leads").update({ next_follow_up: date }).eq("id", item.id);
      if (err) setError(friendlyError(err));
      else {
        setPicking(false);
        router.refresh();
      }
    });

  return (
    <li className={cn("py-3", pending && "opacity-50")} data-company={item.company}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <Link href={`/p/${item.projectId}/leads/${item.id}`} className="font-medium hover:text-link hover:underline">
            {item.company}
          </Link>
          <p className="truncate text-xs text-muted">
            {item.projectName} · {item.stage}
            {item.ownerName ? ` · ${item.ownerName}` : ""}
          </p>
          {item.nextStep ? <p className="mt-0.5 text-sm">→ {item.nextStep}</p> : null}
        </div>
        <FollowUpBadge date={item.date} today={today} />
      </div>
      {error ? <div className="mt-2"><Alert>{error}</Alert></div> : null}
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {item.phone ? (
          <a href={`tel:${item.phone}`} className="inline-flex h-8 items-center rounded-md border border-border px-2.5 text-xs hover:bg-zinc-50">Call</a>
        ) : null}
        <span className="text-xs text-muted">Next follow-up:</span>
        <Button size="sm" variant="secondary" className="h-8 px-2.5 text-xs" disabled={pending} onClick={() => reschedule(addDays(today, 1))}>Tomorrow</Button>
        <Button size="sm" variant="secondary" className="h-8 px-2.5 text-xs" disabled={pending} onClick={() => reschedule(addDays(today, 3))}>+3 days</Button>
        <Button size="sm" variant="secondary" className="h-8 px-2.5 text-xs" disabled={pending} onClick={() => reschedule(addDays(today, 7))}>Next week</Button>
        {picking ? (
          <Input
            type="date"
            aria-label={`New follow-up date for ${item.company}`}
            className="h-8 w-40 text-xs"
            min={today}
            autoFocus
            onChange={(e) => e.target.value && reschedule(e.target.value)}
          />
        ) : (
          <Button size="sm" variant="ghost" className="h-8 px-2.5 text-xs" onClick={() => setPicking(true)}>Pick date</Button>
        )}
        <Button size="sm" variant="ghost" className="h-8 px-2.5 text-xs text-muted" disabled={pending} onClick={() => reschedule(null)}>Clear</Button>
      </div>
    </li>
  );
}
