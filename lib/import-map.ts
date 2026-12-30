import type { CustomField, Json, Stage } from "@/lib/database.types";
import type { Person } from "@/lib/workspace";
import { unwrap } from "./csv.ts";

export type Target =
  | ""
  | "company_name"
  | "contact_name"
  | "email"
  | "phone"
  | "deal_value"
  | "source"
  | "tags"
  | "owner"
  | "stage"
  | "next_step"
  | "next_follow_up"
  | "notes"
  | "lost_reason"
  | `custom:${string}`;

export const STANDARD_TARGETS: { value: Target; label: string; synonyms: string[] }[] = [
  { value: "company_name", label: "Company name", synonyms: ["company", "company name", "organisation", "organization", "business", "account", "client", "firm"] },
  { value: "contact_name", label: "Contact name", synonyms: ["contact", "contact name", "name", "full name", "person", "contact person"] },
  { value: "email", label: "Email", synonyms: ["email", "e-mail", "email address", "mail"] },
  { value: "phone", label: "Phone", synonyms: ["phone", "mobile", "phone number", "cell", "telephone", "contact number", "whatsapp"] },
  { value: "deal_value", label: "Deal value", synonyms: ["deal value", "value", "amount", "deal size", "revenue", "price", "budget"] },
  { value: "source", label: "Source", synonyms: ["source", "lead source", "channel", "origin"] },
  { value: "tags", label: "Tags", synonyms: ["tags", "tag", "labels", "label"] },
  { value: "owner", label: "Owner (email or name)", synonyms: ["owner", "assigned to", "assignee", "sales rep", "rep", "account owner"] },
  { value: "stage", label: "Stage", synonyms: ["stage", "status", "pipeline stage", "deal stage"] },
  { value: "next_step", label: "Next step", synonyms: ["next step", "next action", "todo", "to do"] },
  { value: "next_follow_up", label: "Next follow-up date", synonyms: ["next follow-up", "next follow up", "follow-up", "follow up", "followup", "follow-up date", "next contact", "reminder"] },
  { value: "notes", label: "Notes", synonyms: ["notes", "note", "comments", "comment", "description", "details"] },
  { value: "lost_reason", label: "Lost reason", synonyms: ["lost reason", "reason lost", "loss reason", "reason"] },
];

// "E-mail" -> "e mail", "Amount (BDT)" -> "amount"
const norm = (s: string) =>
  s.toLowerCase().replace(/\([^)]*\)/g, " ").replace(/[_\-.:#]+/g, " ").replace(/\s+/g, " ").trim();

/** Best guess for each column header (each target used at most once). */
export function guessMapping(headers: string[], fields: CustomField[]): Target[] {
  const used = new Set<Target>();
  return headers.map((h) => {
    const n = norm(unwrap(h));
    const custom = fields.find((f) => norm(f.label) === n || norm(f.key) === n);
    let t: Target = custom ? `custom:${custom.key}` : "";
    if (!t) t = STANDARD_TARGETS.find((s) => s.synonyms.some((syn) => norm(syn) === n))?.value ?? "";
    if (t && used.has(t)) t = "";
    if (t) used.add(t);
    return t;
  });
}

function pad(n: number) {
  return String(n).padStart(2, "0");
}

/** Accepts Excel dates, 2026-11-26, 26/11/2026, 26-11-2026, 26.11.2026, "26 Nov 2026". Returns YYYY-MM-DD or null. */
export function parseDate(v: unknown): string | null {
  if (v === null || v === undefined || v === "") return null;
  if (v instanceof Date && !isNaN(v.getTime())) return `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}`;
  const s = String(v).trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) return valid(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/); // day first (Bangladesh/UK style)
  if (m) return valid(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
  // Only fall back to free-form parsing for text with a month name ("26 Nov 2026", "Nov 26, 2026").
  if (!/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/i.test(s) || !/\d{4}/.test(s)) return null;
  const t = Date.parse(s);
  if (!isNaN(t)) {
    const d = new Date(t);
    // Date.parse turns "31 Feb" into 3 March; refuse a day that didn't survive.
    const day = s.match(/(?<![\d:])\d{1,2}(?![\d:])/);
    if (day && +day[0] !== d.getDate()) return null;
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }
  return null;
}
function valid(y: number, mo: number, d: number) {
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d ? `${y}-${pad(mo)}-${pad(d)}` : null;
}

/**
 * "BDT 1,50,000", "৳150000", "$1,200.50" -> number. Null for anything but one plain number, so that
 * "5 lakh", "150k" and "10,000-20,000" are reported instead of being saved as 5, 150 and 10000.
 */
const MONEY = "bdt|tk\\.?|taka|৳|usd|us\\$|\\$|eur|€|gbp|£|inr|rs\\.?|₹";
const PLAIN_NUMBER = new RegExp(`^(?:${MONEY})?\\s*(-?\\d+(?:\\.\\d+)?)\\s*(?:/[-=])?\\s*(?:${MONEY})?\\s*(?:/[-=])?$`, "i");
export function parseNumber(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return isFinite(v) ? v : null;
  // "Tk. 5,000" -> 5000, "BDT 1,50,000" -> 150000, "50,000/-" -> 50000, "$1,200.50" -> 1200.5
  const m = String(v).replace(/,/g, "").trim().match(PLAIN_NUMBER);
  if (!m) return null;
  const n = Number(m[1]);
  return isFinite(n) ? n : null;
}

export type Prepared = {
  rows: Record<string, unknown>[];
  skipped: { row: number; reason: string }[];
  warnings: string[];
};

/** Turns spreadsheet rows into lead inserts using the column mapping. */
export function prepareRows(
  data: unknown[][],
  mapping: Target[],
  ctx: { projectId: string; stages: Stage[]; fields: CustomField[]; owners: Person[]; defaultStageId: string; meId: string },
): Prepared {
  const stageByName = new Map(ctx.stages.map((s) => [norm(s.name), s]));
  const ownerByKey = new Map<string, string>();
  for (const o of ctx.owners) {
    ownerByKey.set(norm(o.email), o.id);
    ownerByKey.set(norm(o.name), o.id);
  }
  const fieldByKey = new Map(ctx.fields.map((f) => [f.key, f]));
  const out: Prepared = { rows: [], skipped: [], warnings: [] };
  const unknownStages = new Set<string>();
  const unknownOwners = new Set<string>();
  let badDates = 0;
  let badNumbers = 0;
  let lostNoReason = 0;
  const base = -Date.now() / 1000;

  data.forEach((raw, i) => {
    const cells = raw.map((c) => (typeof c === "string" ? unwrap(c.trim()) : c));
    const rowNo = i + 2; // +1 header, +1 human counting
    if (cells.every((c) => c === null || c === undefined || String(c).trim() === "")) return; // blank line
    const get = (t: Target) => {
      const idx = mapping.indexOf(t);
      return idx === -1 ? undefined : cells[idx];
    };
    const text = (t: Target) => {
      const v = get(t);
      if (v === undefined || v === null || String(v).trim() === "") return null;
      return String(v).trim();
    };

    const company = text("company_name");
    if (!company) {
      out.skipped.push({ row: rowNo, reason: "no company name" });
      return;
    }

    let stage = ctx.stages.find((s) => s.id === ctx.defaultStageId)!;
    const stageText = text("stage");
    if (stageText) {
      const found = stageByName.get(norm(stageText));
      if (found) stage = found;
      else unknownStages.add(stageText);
    }

    let owner: string | null = ctx.meId;
    const ownerText = text("owner");
    if (ownerText) {
      const found = ownerByKey.get(norm(ownerText));
      if (found) owner = found;
      else unknownOwners.add(ownerText);
    }

    const valueRaw = get("deal_value");
    let value = parseNumber(valueRaw);
    if (value !== null && value >= 1e12) value = null; // too big for the database column, which would refuse the whole file
    if (valueRaw !== undefined && valueRaw !== "" && (value === null || value < 0)) badNumbers++;

    const fuRaw = get("next_follow_up");
    const followUp = parseDate(fuRaw);
    if (fuRaw !== undefined && fuRaw !== "" && fuRaw !== null && !followUp) badDates++;

    let lostReason = text("lost_reason");
    if (stage.kind === "lost" && !lostReason) {
      lostReason = "Imported as lost (no reason given)";
      lostNoReason++;
    }

    const custom: Record<string, Json> = {};
    mapping.forEach((t, idx) => {
      if (!t.startsWith("custom:")) return;
      const f = fieldByKey.get(t.slice(7));
      const v = cells[idx];
      if (!f || v === undefined || v === null || String(v).trim() === "") return;
      if (f.type === "number") {
        const n = parseNumber(v);
        if (n === null) badNumbers++;
        else custom[f.key] = n;
      } else if (f.type === "date") {
        const d = parseDate(v);
        if (!d) badDates++;
        else custom[f.key] = d;
      } else if (f.type === "dropdown") {
        const match = f.options.find((o) => norm(o) === norm(String(v)));
        custom[f.key] = match ?? String(v).trim();
      } else custom[f.key] = String(v).trim();
    });

    out.rows.push({
      project_id: ctx.projectId,
      stage_id: stage.id,
      company_name: company.slice(0, 200),
      contact_name: text("contact_name"),
      email: text("email"),
      phone: text("phone"),
      deal_value: value !== null && value >= 0 ? value : null,
      source: text("source"),
      tags: (text("tags") ?? "").split(/[,;|]/).map((t) => t.trim()).filter(Boolean),
      owner_id: owner,
      next_step: text("next_step"),
      next_follow_up: followUp,
      notes: text("notes"),
      lost_reason: stage.kind === "lost" ? lostReason : null,
      custom,
      board_position: base + i,
    });
  });

  if (unknownStages.size)
    out.warnings.push(`Stage not recognised, used the default stage instead: ${[...unknownStages].slice(0, 5).join(", ")}${unknownStages.size > 5 ? "…" : ""}`);
  if (unknownOwners.size)
    out.warnings.push(`Owner not found in this project, you will be the owner instead: ${[...unknownOwners].slice(0, 5).join(", ")}${unknownOwners.size > 5 ? "…" : ""}`);
  if (badDates) out.warnings.push(`${badDates} date value(s) couldn't be read and were left empty (use e.g. 2026-11-26 or 26/11/2026).`);
  if (badNumbers) out.warnings.push(`${badNumbers} number value(s) couldn't be read and were left empty.`);
  if (lostNoReason) out.warnings.push(`${lostNoReason} lost lead(s) had no reason; they're marked "Imported as lost (no reason given)".`);
  return out;
}
