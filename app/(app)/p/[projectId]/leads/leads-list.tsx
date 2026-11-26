"use client";
import Link from "@/components/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { CustomField, Stage } from "@/lib/database.types";
import type { LeadRow, Person } from "@/lib/workspace";
import { formatMoney } from "@/lib/format";
import { formatDate, todayIn } from "@/lib/dates";
import {
  EMPTY_FILTERS,
  activeFilterCount,
  applyFilters,
  filtersFromParams,
  filtersToParams,
  sortLeads,
  type CustomFilter,
  type Filters,
  type Sort,
  type SortKey,
} from "@/lib/lead-filter";
import { Badge, Button, Card, Input, Select, cn, SectionLabel } from "@/components/ui";
import { Avatar, FollowUpBadge } from "@/components/lead-bits";
import { downloadText, toCsv } from "@/lib/csv";

type Props = {
  projectId: string;
  projectName: string;
  leads: LeadRow[];
  stages: Stage[];
  fields: CustomField[];
  people: Person[];
  owners: Person[];
  currency: string;
  today: string;
  timezone: string;
  meId: string;
};

const COLUMNS: { key: SortKey; label: string; className?: string }[] = [
  { key: "company", label: "Company" },
  { key: "stage", label: "Stage" },
  { key: "value", label: "Value", className: "text-right" },
  { key: "owner", label: "Owner" },
  { key: "follow_up", label: "Follow-up" },
  { key: "updated", label: "Updated" },
];

export function LeadsList(props: Props) {
  const { projectId, leads, stages, fields, people, owners, currency, today, timezone, meId } = props;
  const params = useSearchParams();
  const initial = useMemo(() => filtersFromParams(new URLSearchParams(params.toString())), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [filters, setFilters] = useState<Filters>(initial.filters);
  const [sort, setSort] = useState<Sort>(initial.sort);
  const [showFilters, setShowFilters] = useState(activeFilterCount(initial.filters) > 0);

  const names = useMemo(() => new Map(people.map((p) => [p.id, p.name])), [people]);
  const stageById = useMemo(() => new Map(stages.map((s) => [s.id, s])), [stages]);
  const rows = useMemo(
    () => sortLeads(applyFilters(leads, filters, { meId, today, stages, fields, names }), sort, { stages, names }),
    [leads, filters, sort, meId, today, stages, fields, names],
  );
  const total = rows.reduce((s, l) => s + (l.deal_value ?? 0), 0);
  const sources = useMemo(() => [...new Set(leads.map((l) => l.source).filter(Boolean) as string[])].sort(), [leads]);
  const tags = useMemo(() => [...new Set(leads.flatMap((l) => l.tags))].sort(), [leads]);

  // Keep the URL in sync so the view can be bookmarked and exported as shown.
  useEffect(() => {
    const qs = filtersToParams(filters, sort).toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  }, [filters, sort]);

  const patch = (p: Partial<Filters>) => setFilters((f) => ({ ...f, ...p }));
  const patchCustom = (key: string, p: Partial<CustomFilter>) =>
    setFilters((f) => ({ ...f, custom: { ...f.custom, [key]: { ...f.custom[key], ...p } } }));
  const toggleSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "company" || key === "stage" || key === "follow_up" ? "asc" : "desc" }));
  const count = activeFilterCount(filters);

  // Export exactly what the list shows (current filters + sort).
  function exportCsv() {
    const header = [
      "Company", "Contact", "Email", "Phone", "Stage", "Deal value", "Currency", "Owner", "Source", "Tags",
      "Next step", "Next follow-up", "Lost reason", ...fields.map((f) => f.label), "Created", "Updated",
    ];
    const body = rows.map((l) => [
      l.company_name, l.contact_name, l.email, l.phone, stageById.get(l.stage_id)?.name ?? "", l.deal_value, currency,
      l.owner_id ? names.get(l.owner_id) ?? "" : "", l.source, l.tags.join(", "), l.next_step, l.next_follow_up, l.lost_reason,
      ...fields.map((f) => (l.custom?.[f.key] === undefined || l.custom?.[f.key] === null ? "" : String(l.custom[f.key]))),
      todayIn(timezone, new Date(l.created_at)), todayIn(timezone, new Date(l.updated_at)),
    ]);
    const safe = props.projectName.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "leads";
    downloadText(`${safe}-leads-${today}.csv`, toCsv([header, ...body]));
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><SectionLabel>Leads</SectionLabel><h1 className="text-[26px] font-medium tracking-[-0.01em]">{props.projectName}</h1></div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/p/${projectId}/board`} className="inline-flex h-9 items-center rounded-lg border border-border bg-surface px-3 text-sm hover:bg-zinc-50">Board view</Link>
          <Link href={`/p/${projectId}/import`} className="inline-flex h-9 items-center rounded-lg border border-border bg-surface px-3 text-sm hover:bg-zinc-50">Import</Link>
          <Button size="sm" variant="secondary" onClick={exportCsv} disabled={!rows.length} data-testid="export-csv">
            Export CSV ({rows.length})
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Input
          aria-label="Search leads"
          type="search"
          placeholder="Search company, contact, email, phone, tag…"
          className="h-10 min-w-0 flex-1 basis-full sm:basis-0"
          value={filters.q}
          onChange={(e) => patch({ q: e.target.value })}
        />
        <Button type="button" variant={count ? "primary" : "secondary"} className="h-10" onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters}>
          Filters{count ? ` (${count})` : ""}
        </Button>
        <Button
          type="button"
          variant={filters.owner === "me" ? "primary" : "secondary"}
          className="h-10"
          onClick={() => patch({ owner: filters.owner === "me" ? "" : "me" })}
        >
          My leads
        </Button>
        <Select
          aria-label="Sort by"
          className="h-10 w-auto md:hidden"
          value={`${sort.key}:${sort.dir}`}
          onChange={(e) => {
            const [key, dir] = e.target.value.split(":") as [SortKey, "asc" | "desc"];
            setSort({ key, dir });
          }}
        >
          <option value="updated:desc">Recently updated</option>
          <option value="created:desc">Newest</option>
          <option value="follow_up:asc">Follow-up date</option>
          <option value="value:desc">Highest value</option>
          <option value="company:asc">Company A–Z</option>
          <option value="stage:asc">Stage</option>
        </Select>
      </div>

      {showFilters ? (
        <Card className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3" data-testid="filters">
          <fieldset className="space-y-1.5 sm:col-span-2 lg:col-span-3">
            <legend className="text-sm font-medium">Stage</legend>
            <div className="flex flex-wrap gap-2">
              {stages.map((s) => {
                const on = filters.stages.includes(s.id);
                return (
                  <button
                    key={s.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => patch({ stages: on ? filters.stages.filter((x) => x !== s.id) : [...filters.stages, s.id] })}
                    className={cn("rounded-full border px-3 py-1.5 text-sm", on ? "border-fern bg-indigo-50 text-indigo-800" : "border-border bg-surface hover:bg-zinc-50")}
                  >
                    {s.name}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <FilterSelect label="Owner" value={filters.owner} onChange={(v) => patch({ owner: v })}>
            <option value="">Anyone</option>
            <option value="me">Me</option>
            <option value="none">No owner</option>
            {owners.filter((o) => o.id !== meId).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </FilterSelect>
          <FilterSelect label="Follow-up" value={filters.followUp} onChange={(v) => patch({ followUp: v as Filters["followUp"] })}>
            <option value="">Any</option>
            <option value="overdue">Overdue</option>
            <option value="today">Due today or overdue</option>
            <option value="week">Due within 7 days</option>
            <option value="none">No follow-up set</option>
          </FilterSelect>
          <FilterSelect label="Tag" value={filters.tag} onChange={(v) => patch({ tag: v })}>
            <option value="">Any</option>
            {tags.map((t) => <option key={t} value={t}>{t}</option>)}
          </FilterSelect>
          <FilterSelect label="Source" value={filters.source} onChange={(v) => patch({ source: v })}>
            <option value="">Any</option>
            {sources.map((s) => <option key={s} value={s}>{s}</option>)}
          </FilterSelect>
          {fields.map((f) => (
            <CustomFilterInput key={f.id} field={f} value={filters.custom[f.key] ?? {}} onChange={(p) => patchCustom(f.key, p)} />
          ))}
          <div className="flex items-end">
            <Button type="button" variant="ghost" onClick={() => setFilters({ ...EMPTY_FILTERS, q: filters.q })} disabled={!count}>
              Clear filters
            </Button>
          </div>
        </Card>
      ) : null}

      <p className="text-sm text-muted" data-testid="list-summary">
        <span data-testid="list-count">{rows.length}</span> lead{rows.length === 1 ? "" : "s"}
        {rows.length !== leads.length ? ` of ${leads.length}` : ""} · total{" "}
        <span data-testid="list-total">{formatMoney(total, currency)}</span>
      </p>

      {/* Phones: cards */}
      <ul className="space-y-2 md:hidden" data-testid="lead-cards">
        {rows.map((l) => {
          const st = stageById.get(l.stage_id);
          return (
            <li key={l.id}>
              <Link href={`/p/${projectId}/leads/${l.id}`} className="block rounded-xl border border-border bg-surface p-3 active:bg-zinc-50">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-semibold">{l.company_name}</p>
                  {st ? <Badge tone={st.kind === "won" ? "green" : st.kind === "lost" ? "red" : "neutral"}>{st.name}</Badge> : null}
                </div>
                {l.contact_name ? <p className="text-sm text-muted">{l.contact_name}</p> : null}
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-sm">
                  {l.deal_value ? <span className="font-medium">{formatMoney(l.deal_value, currency)}</span> : null}
                  <FollowUpBadge date={l.next_follow_up} today={today} />
                  {l.owner_id ? <span className="text-xs text-muted">· {names.get(l.owner_id) ?? "Former teammate"}</span> : null}
                </div>
              </Link>
            </li>
          );
        })}
      </ul>

      {/* Tablet/desktop: table */}
      <Card className="hidden overflow-x-auto md:block">
        <table className="w-full text-sm" data-testid="lead-table">
          <thead className="border-b border-border bg-zinc-50 text-left text-xs uppercase tracking-wide text-muted">
            <tr>
              {COLUMNS.map((c) => (
                <th key={c.key} className={cn("px-3 py-2 font-medium", c.className)} aria-sort={sort.key === c.key ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
                  <button type="button" onClick={() => toggleSort(c.key)} className="inline-flex items-center gap-1 hover:text-foreground">
                    {c.label}
                    {sort.key === c.key ? <span aria-hidden>{sort.dir === "asc" ? "▲" : "▼"}</span> : null}
                  </button>
                </th>
              ))}
              {fields.map((f) => (
                <th key={f.id} className="px-3 py-2 font-medium">{f.label}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((l) => {
              const st = stageById.get(l.stage_id);
              return (
                <tr key={l.id} className="hover:bg-zinc-50">
                  <td className="px-3 py-2">
                    <Link href={`/p/${projectId}/leads/${l.id}`} className="font-medium hover:text-link hover:underline">{l.company_name}</Link>
                    {l.contact_name ? <div className="text-xs text-muted">{l.contact_name}</div> : null}
                  </td>
                  <td className="px-3 py-2">{st ? <Badge tone={st.kind === "won" ? "green" : st.kind === "lost" ? "red" : "neutral"}>{st.name}</Badge> : null}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">{l.deal_value ? formatMoney(l.deal_value, currency) : ""}</td>
                  <td className="px-3 py-2">
                    {l.owner_id ? (
                      <span className="inline-flex items-center gap-1.5"><Avatar name={names.get(l.owner_id) ?? "?"} /> <span className="truncate">{names.get(l.owner_id) ?? "Former teammate"}</span></span>
                    ) : <span className="text-muted">—</span>}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2"><FollowUpBadge date={l.next_follow_up} today={today} /></td>
                  <td className="whitespace-nowrap px-3 py-2 text-muted">{formatDate(todayIn(timezone, new Date(l.updated_at)), { year: false })}</td>
                  {fields.map((f) => (
                    <td key={f.id} className="px-3 py-2">{l.custom?.[f.key] === undefined || l.custom?.[f.key] === null ? "" : String(l.custom[f.key])}</td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>

      {rows.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted">
          {leads.length ? "No leads match these filters." : "No leads yet. Tap + Lead to add one."}
        </p>
      ) : null}
    </div>
  );
}

function FilterSelect({ label, value, onChange, children }: { label: string; value: string; onChange: (v: string) => void; children: React.ReactNode }) {
  return (
    <label className="space-y-1.5 text-sm font-medium">
      <span className="block">{label}</span>
      <Select className="h-10" value={value} onChange={(e) => onChange(e.target.value)}>{children}</Select>
    </label>
  );
}

function CustomFilterInput({ field, value, onChange }: { field: CustomField; value: CustomFilter; onChange: (p: Partial<CustomFilter>) => void }) {
  if (field.type === "dropdown")
    return (
      <FilterSelect label={field.label} value={value.eq ?? ""} onChange={(v) => onChange({ eq: v })}>
        <option value="">Any</option>
        {field.options.map((o) => <option key={o} value={o}>{o}</option>)}
      </FilterSelect>
    );
  if (field.type === "text")
    return (
      <label className="space-y-1.5 text-sm font-medium">
        <span className="block">{field.label} contains</span>
        <Input className="h-10" value={value.contains ?? ""} onChange={(e) => onChange({ contains: e.target.value })} />
      </label>
    );
  const [a, b] = field.type === "number" ? (["min", "max"] as const) : (["from", "to"] as const);
  return (
    <fieldset className="space-y-1.5 text-sm font-medium">
      <legend>{field.label}</legend>
      <div className="flex gap-2">
        <Input aria-label={`${field.label} ${a}`} className="h-10" type={field.type === "date" ? "date" : "text"} inputMode={field.type === "number" ? "decimal" : undefined} placeholder={a} value={value[a] ?? ""} onChange={(e) => onChange({ [a]: e.target.value })} />
        <Input aria-label={`${field.label} ${b}`} className="h-10" type={field.type === "date" ? "date" : "text"} inputMode={field.type === "number" ? "decimal" : undefined} placeholder={b} value={value[b] ?? ""} onChange={(e) => onChange({ [b]: e.target.value })} />
      </div>
    </fieldset>
  );
}
