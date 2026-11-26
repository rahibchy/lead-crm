import type { CustomField, Stage } from "@/lib/database.types";
import type { LeadRow } from "@/lib/workspace";

export type CustomFilter = { eq?: string; contains?: string; min?: string; max?: string; from?: string; to?: string };
export type Filters = {
  q: string;
  stages: string[];
  owner: string; // "" any | "me" | "none" | user id
  tag: string;
  source: string;
  followUp: "" | "overdue" | "today" | "week" | "none";
  custom: Record<string, CustomFilter>;
};
export type SortKey = "company" | "stage" | "value" | "owner" | "follow_up" | "created" | "updated";
export type Sort = { key: SortKey; dir: "asc" | "desc" };

export const EMPTY_FILTERS: Filters = { q: "", stages: [], owner: "", tag: "", source: "", followUp: "", custom: {} };
export const DEFAULT_SORT: Sort = { key: "updated", dir: "desc" };

type Ctx = { meId: string; today: string; stages: Stage[]; fields: CustomField[]; names: Map<string, string> };

function addDays(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function applyFilters(leads: LeadRow[], f: Filters, ctx: Ctx): LeadRow[] {
  const q = f.q.trim().toLowerCase();
  const weekEnd = addDays(ctx.today, 7);
  return leads.filter((l) => {
    if (q && ![l.company_name, l.contact_name, l.email, l.phone, l.next_step, l.source, ...l.tags].some((v) => v?.toLowerCase().includes(q))) return false;
    if (f.stages.length && !f.stages.includes(l.stage_id)) return false;
    if (f.owner === "me" && l.owner_id !== ctx.meId) return false;
    if (f.owner === "none" && l.owner_id) return false;
    if (f.owner && !["me", "none"].includes(f.owner) && l.owner_id !== f.owner) return false;
    if (f.tag && !l.tags.some((t) => t.toLowerCase() === f.tag.toLowerCase())) return false;
    if (f.source && (l.source ?? "").toLowerCase() !== f.source.toLowerCase()) return false;
    if (f.followUp) {
      const d = l.next_follow_up;
      if (f.followUp === "none" && d) return false;
      if (f.followUp === "overdue" && !(d && d < ctx.today)) return false;
      if (f.followUp === "today" && !(d && d <= ctx.today)) return false; // today + overdue
      if (f.followUp === "week" && !(d && d <= weekEnd)) return false;
    }
    for (const field of ctx.fields) {
      const cf = f.custom[field.key];
      if (!cf) continue;
      const raw = l.custom?.[field.key];
      const v = raw === null || raw === undefined ? "" : String(raw);
      if (cf.eq && v !== cf.eq) return false;
      if (cf.contains && !v.toLowerCase().includes(cf.contains.toLowerCase())) return false;
      if (cf.min && !(v !== "" && Number(v) >= Number(cf.min))) return false;
      if (cf.max && !(v !== "" && Number(v) <= Number(cf.max))) return false;
      if (cf.from && !(v && v >= cf.from)) return false;
      if (cf.to && !(v && v <= cf.to)) return false;
    }
    return true;
  });
}

export function sortLeads(leads: LeadRow[], s: Sort, ctx: Pick<Ctx, "stages" | "names">): LeadRow[] {
  const stageIndex = new Map(ctx.stages.map((st, i) => [st.id, i]));
  const val = (l: LeadRow): string | number | null => {
    switch (s.key) {
      case "company": return l.company_name.toLowerCase();
      case "stage": return stageIndex.get(l.stage_id) ?? 999;
      case "value": return l.deal_value;
      case "owner": return l.owner_id ? (ctx.names.get(l.owner_id) ?? "").toLowerCase() : null;
      case "follow_up": return l.next_follow_up;
      case "created": return l.created_at;
      case "updated": return l.updated_at;
    }
  };
  const dir = s.dir === "asc" ? 1 : -1;
  return [...leads].sort((a, b) => {
    const x = val(a), y = val(b);
    if (x === y) return 0;
    if (x === null) return 1; // empties last
    if (y === null) return -1;
    return (x < y ? -1 : 1) * dir;
  });
}

// ---- URL <-> filters (so a filtered view can be bookmarked, shared and exported)

export function filtersFromParams(p: URLSearchParams): { filters: Filters; sort: Sort } {
  const custom: Record<string, CustomFilter> = {};
  for (const [k, v] of p.entries()) {
    const m = k.match(/^cf_([a-z0-9_]+?)(?:__(eq|contains|min|max|from|to))?$/);
    if (!m || !v) continue;
    (custom[m[1]] ??= {})[(m[2] ?? "eq") as keyof CustomFilter] = v;
  }
  const fu = p.get("fu") ?? "";
  const key = (p.get("sort") ?? DEFAULT_SORT.key) as SortKey;
  return {
    filters: {
      q: p.get("q") ?? "",
      stages: (p.get("stage") ?? "").split(",").filter(Boolean),
      owner: p.get("owner") ?? "",
      tag: p.get("tag") ?? "",
      source: p.get("source") ?? "",
      followUp: (["overdue", "today", "week", "none"].includes(fu) ? fu : "") as Filters["followUp"],
      custom,
    },
    sort: {
      key: ["company", "stage", "value", "owner", "follow_up", "created", "updated"].includes(key) ? key : DEFAULT_SORT.key,
      dir: p.get("dir") === "asc" ? "asc" : p.get("dir") === "desc" ? "desc" : DEFAULT_SORT.dir,
    },
  };
}

export function filtersToParams(f: Filters, s: Sort): URLSearchParams {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.stages.length) p.set("stage", f.stages.join(","));
  if (f.owner) p.set("owner", f.owner);
  if (f.tag) p.set("tag", f.tag);
  if (f.source) p.set("source", f.source);
  if (f.followUp) p.set("fu", f.followUp);
  for (const [key, cf] of Object.entries(f.custom)) {
    for (const [op, v] of Object.entries(cf)) if (v) p.set(op === "eq" ? `cf_${key}` : `cf_${key}__${op}`, v);
  }
  if (s.key !== DEFAULT_SORT.key || s.dir !== DEFAULT_SORT.dir) {
    p.set("sort", s.key);
    p.set("dir", s.dir);
  }
  return p;
}

export function activeFilterCount(f: Filters) {
  return (
    (f.stages.length ? 1 : 0) +
    (f.owner ? 1 : 0) +
    (f.tag ? 1 : 0) +
    (f.source ? 1 : 0) +
    (f.followUp ? 1 : 0) +
    Object.values(f.custom).filter((c) => Object.values(c).some(Boolean)).length
  );
}
