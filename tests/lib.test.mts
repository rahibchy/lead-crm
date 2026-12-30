import assert from "node:assert/strict";
import { test } from "node:test";
import * as XLSX from "xlsx";
import { toCsv } from "../lib/csv.ts";
import { renderDigest } from "../lib/digest-email.ts";
import { keepEdits } from "../lib/form-merge.ts";
import { parseDate, parseNumber, prepareRows, type Target } from "../lib/import-map.ts";
import { safeNext } from "../lib/safe-next.ts";

test("after login, only our own pages are allowed", () => {
  for (const bad of ["//evil.com", "/\\evil.com", "/\t/evil.com", "https://evil.com", "/.//evil.com", "/x/..//evil.com", "/%2e//evil.com"]) {
    assert.equal(safeNext(bad), "/", bad);
  }
  assert.equal(safeNext("/p/1/leads?q=a"), "/p/1/leads?q=a");
  assert.equal(safeNext(null), "/");
});

test("amounts are read whole or not at all", () => {
  const good: [string, number][] = [["BDT 1,50,000", 150000], ["৳150000", 150000], ["$1,200.50", 1200.5], ["Tk. 5,000", 5000],
    ["50,000/-", 50000], ["Tk 5,000/-", 5000], ["5000 BDT", 5000], [" 42 ", 42], ["-7", -7]];
  for (const [text, n] of good) assert.equal(parseNumber(text), n, text);
  for (const bad of ["5 lakh", "Tk 2.5 lac", "150k", "1 50 000", "10,000-20,000", "about 500", "n/a", ""]) assert.equal(parseNumber(bad), null, bad);
  assert.equal(parseNumber(12.5), 12.5);
});

test("importing our own export gives back what was exported", () => {
  const csv = toCsv([
    ["Company", "Phone", "Next step", "WhatsApp", "Code"],
    ["+Plus Ltd", "+880 1711-000000", "-call back", "01711-000000", "@north"],
  ]);
  // the same read options as the import screen
  const wb = XLSX.read(new TextEncoder().encode(csv).buffer, { cellDates: true, dense: true, raw: true });
  const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: "", blankrows: true });
  const fields = ["whatsapp", "code"].map((key) => ({ id: key, project_id: "p", key, label: key, type: "text" as const, options: [], position: 0, created_at: "" }));
  const mapping: Target[] = ["company_name", "phone", "next_step", "custom:whatsapp", "custom:code"];
  const [lead] = prepare(rows.slice(1), mapping, fields).rows;
  assert.equal(lead.company_name, "+Plus Ltd");
  assert.equal(lead.phone, "+880 1711-000000");
  assert.equal(lead.next_step, "-call back");
  assert.deepEqual(lead.custom, { whatsapp: "01711-000000", code: "@north" });
});

test("an amount too big for the database is reported, not sent", () => {
  const out = prepare([["A", "1000000000000"], ["B", "999999999999"]], ["company_name", "deal_value"]);
  assert.deepEqual(out.rows.map((r) => r.deal_value), [null, 999999999999]);
  assert.equal(out.warnings.length, 1);
});

test("impossible dates are not rolled into the next month", () => {
  for (const bad of ["31 Feb 2026", "Feb 31, 2026", "31-Apr-2026"]) assert.equal(parseDate(bad), null, bad);
  for (const [text, date] of [["26 Nov 2026", "2026-11-26"], ["Nov 26, 2026", "2026-11-26"], ["28 Feb 2026 10:30", "2026-02-28"], ["Nov 2026", "2026-11-01"]])
    assert.equal(parseDate(text), date, text);
});

test("the email subject counts only today's leads as due today", () => {
  const lead = (next_follow_up: string) => ({ id: "1", project_id: "p", company_name: "A", next_step: null, next_follow_up, stage: "Demo", project: "P" });
  const subject = (...dates: string[]) => renderDigest("Sam", dates.map(lead), "2026-12-30", "https://x.example").subject;
  assert.equal(subject("2026-12-01", "2026-12-02"), "2 follow-ups overdue");
  assert.equal(subject("2026-12-30"), "1 follow-up due today");
  assert.equal(subject("2026-12-30", "2026-12-01"), "1 follow-up due today · 1 overdue");
});

test("fresh data does not wipe what the user has typed", () => {
  const base = { company_name: "Acme", phone: "1" };
  const values = { company_name: "Acme Ltd", phone: "1" };
  assert.deepEqual(keepEdits(values, base, { company_name: "Acme", phone: "2", new_field: "" }), { company_name: "Acme Ltd", phone: "2", new_field: "" });
});

function prepare(data: unknown[][], mapping: Target[], fields: Parameters<typeof prepareRows>[2]["fields"] = []) {
  const stages = [{ id: "s", project_id: "p", name: "Demo", position: 0, kind: "open" as const, created_at: "" }];
  return prepareRows(data, mapping, { projectId: "p", stages, fields, owners: [], defaultStageId: "s", meId: "me" });
}
