"use client";
import Link from "@/components/link";
import { useMemo, useState } from "react";
import type { Stage } from "@/lib/database.types";
import { formatMoney } from "@/lib/format";
import { Card, cn, SectionLabel } from "@/components/ui";

type MiniLead = { stage_id: string; deal_value: number | null; owner_id: string | null; lost_reason: string | null };

export function DashboardView({
  projectId,
  projectName,
  stages,
  leads: all,
  currency,
  meId,
}: {
  projectId: string;
  projectName: string;
  stages: Stage[];
  leads: MiniLead[];
  currency: string;
  meId: string;
}) {
  const [mine, setMine] = useState(false);
  const leads = useMemo(() => (mine ? all.filter((l) => l.owner_id === meId) : all), [all, mine, meId]);

  const stats = useMemo(() => {
    const byStage = stages.map((s) => {
      const list = leads.filter((l) => l.stage_id === s.id);
      return { stage: s, count: list.length, value: list.reduce((sum, l) => sum + (l.deal_value ?? 0), 0) };
    });
    const sumBy = (kind: Stage["kind"]) => byStage.filter((b) => b.stage.kind === kind).reduce((a, b) => ({ count: a.count + b.count, value: a.value + b.value }), { count: 0, value: 0 });
    const open = sumBy("open");
    const won = sumBy("won");
    const lost = sumBy("lost");
    const closed = won.count + lost.count;
    const reasons = new Map<string, number>();
    const lostIds = new Set(stages.filter((s) => s.kind === "lost").map((s) => s.id));
    for (const l of leads) if (lostIds.has(l.stage_id) && l.lost_reason) reasons.set(l.lost_reason, (reasons.get(l.lost_reason) ?? 0) + 1);
    return {
      byStage,
      open,
      won,
      lost,
      winRate: closed ? Math.round((won.count / closed) * 100) : null,
      winRateValue: won.value + lost.value ? Math.round((won.value / (won.value + lost.value)) * 100) : null,
      maxCount: Math.max(1, ...byStage.map((b) => b.count)),
      reasons: [...reasons.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5),
    };
  }, [leads, stages]);

  return (
    <div className="space-y-4" data-testid="dashboard">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><SectionLabel>Dashboard</SectionLabel><h1 className="text-[26px] font-medium tracking-[-0.01em]">{projectName}</h1></div>
        <label className="flex h-10 items-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-fern" checked={mine} onChange={(e) => setMine(e.target.checked)} />
          Only my leads
        </label>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Leads" value={String(leads.length)} sub={`${stats.open.count} open`} testId="kpi-leads" />
        <Kpi label="Open pipeline" value={formatMoney(stats.open.value, currency)} sub={`${stats.open.count} lead${stats.open.count === 1 ? "" : "s"}`} testId="kpi-open" />
        <Kpi label="Won (onboarded)" value={formatMoney(stats.won.value, currency)} sub={`${stats.won.count} won · ${stats.lost.count} lost`} testId="kpi-won" />
        <Kpi
          label="Win rate"
          value={stats.winRate === null ? "—" : `${stats.winRate}%`}
          sub={stats.winRate === null ? "No won or lost leads yet" : `Won ÷ (won + lost)${stats.winRateValue !== null ? ` · ${stats.winRateValue}% by value` : ""}`}
          testId="kpi-winrate"
        />
      </div>

      <Card className="p-4 sm:p-5">
        <h2 className="mb-3 font-semibold">By stage</h2>
        <ul className="space-y-3" data-testid="stage-stats">
          {stats.byStage.map(({ stage, count, value }) => (
            <li key={stage.id} data-stage={stage.name} data-count={count} data-value={value}>
              <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                <Link href={`/p/${projectId}/leads?stage=${stage.id}`} className="font-medium hover:text-link hover:underline">
                  {stage.name}
                </Link>
                <span className="text-muted">
                  <strong className="text-foreground">{count}</strong> lead{count === 1 ? "" : "s"} · {formatMoney(value, currency)}
                </span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-zinc-100" aria-hidden>
                <div
                  className={cn("h-full rounded-full", stage.kind === "won" ? "bg-emerald-500" : stage.kind === "lost" ? "bg-red-400" : "bg-foreground/70")}
                  style={{ width: `${(count / stats.maxCount) * 100}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted">Click a stage to see its leads in the list view.</p>
      </Card>

      {stats.reasons.length ? (
        <Card className="p-4 sm:p-5">
          <h2 className="mb-2 font-semibold">Top lost reasons</h2>
          <ul className="space-y-1 text-sm">
            {stats.reasons.map(([reason, n]) => (
              <li key={reason} className="flex justify-between gap-2">
                <span className="min-w-0 truncate">{reason}</span>
                <span className="text-muted">{n}</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}

function Kpi({ label, value, sub, testId }: { label: string; value: string; sub: string; testId: string }) {
  return (
    <Card className="p-4" data-testid={testId}>
      <p className="label-caps text-muted">{label}</p>
      <p className="mt-1 break-words text-lg font-semibold leading-tight sm:text-2xl" data-value>{value}</p>
      <p className="mt-0.5 text-xs text-muted">{sub}</p>
    </Card>
  );
}
