"use client";
import Link from "@/components/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { friendlyError } from "@/lib/errors";
import type { CustomField, Stage } from "@/lib/database.types";
import type { Person } from "@/lib/workspace";
import { STANDARD_TARGETS, guessMapping, prepareRows, type Target } from "@/lib/import-map";
import { Alert, Button, Card, Select } from "@/components/ui";

type Props = { projectId: string; stages: Stage[]; fields: CustomField[]; owners: Person[]; meId: string };
type Sheet = { fileName: string; headers: string[]; data: unknown[][] };

const MAX_ROWS = 2000; // one insert has to finish within the database's 8-second limit

export function ImportWizard({ projectId, stages, fields, owners, meId }: Props) {
  const router = useRouter();
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [mapping, setMapping] = useState<Target[]>([]);
  const [defaultStageId, setDefaultStageId] = useState((stages.find((s) => s.kind === "open") ?? stages[0])?.id ?? "");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ created: number; skipped: number } | null>(null);

  const targets = useMemo(
    () => [...STANDARD_TARGETS.map((t) => ({ value: t.value, label: t.label })), ...fields.map((f) => ({ value: `custom:${f.key}` as Target, label: `${f.label} (custom)` }))],
    [fields],
  );

  const prepared = useMemo(
    () => (sheet ? prepareRows(sheet.data, mapping, { projectId, stages, fields, owners, defaultStageId, meId }) : null),
    [sheet, mapping, projectId, stages, fields, owners, defaultStageId, meId],
  );

  async function onFile(file: File) {
    setError("");
    setDone(null);
    setSheet(null);
    if (file.size > 10 * 1024 * 1024) return setError("That file is larger than 10 MB. Split it into smaller files.");
    try {
      const XLSX = await import("xlsx");
      // raw: true keeps CSV cells as text (no US-style 05/11 -> 11 May, no lost "+" or leading 0);
      // real Excel files still give real dates.
      const wb = XLSX.read(await file.arrayBuffer(), { cellDates: true, dense: true, raw: true });
      const ws = wb.Sheets[wb.SheetNames[0]];
      // blankrows: true keeps row numbers in messages matching the spreadsheet.
      const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: "", blankrows: true });
      if (rows.length < 2) return setError("The file needs a header row and at least one row of data.");
      const headers = (rows[0] as unknown[]).map((h, i) => String(h ?? "").trim() || `Column ${i + 1}`);
      const data = rows.slice(1, MAX_ROWS + 1) as unknown[][];
      setSheet({ fileName: file.name, headers, data });
      setMapping(guessMapping(headers, fields));
      if (rows.length - 1 > MAX_ROWS) setError(`Only the first ${MAX_ROWS} rows will be imported.`);
    } catch {
      setError("Couldn't read that file. Save it as .xlsx or .csv and try again.");
    }
  }

  async function runImport() {
    if (!prepared?.rows.length) return;
    setBusy(true);
    setError("");
    // One insert, so either every row is saved or none is and retrying can't create duplicates.
    const { error: err, count } = await createClient().from("leads").insert(prepared.rows as never, { count: "exact" });
    setBusy(false);
    if (err) {
      // No error code means the request itself failed, so we can't know whether the rows were saved.
      setError(
        err.code
          ? `${friendlyError(err)} Nothing was imported.${err.code === "57014" ? " Try a smaller file." : ""}`
          : "The connection dropped. Check the lead list before importing again.",
      );
      router.refresh();
      return;
    }
    const created = count ?? prepared.rows.length;
    setDone({ created, skipped: prepared.skipped.length });
    router.refresh();
  }

  if (done)
    return (
      <Card className="space-y-3 p-5" data-testid="import-done">
        <Alert tone="success">
          <span data-testid="import-created">{done.created}</span> lead{done.created === 1 ? "" : "s"} imported
          {done.skipped ? `, ${done.skipped} row(s) skipped` : ""}.
        </Alert>
        <div className="flex gap-2">
          <Link href={`/p/${projectId}/leads`} className="inline-flex h-11 items-center rounded-lg bg-brand px-4 text-sm font-medium text-white">View leads</Link>
          <Button variant="secondary" onClick={() => { setDone(null); setSheet(null); }}>Import another file</Button>
        </div>
      </Card>
    );

  return (
    <div className="space-y-4">
      {error ? <Alert>{error}</Alert> : null}

      <Card className="p-5">
        <label className="block space-y-2">
          <span className="text-sm font-medium">1. Choose a file</span>
          <input
            type="file"
            accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
            className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-brand file:px-4 file:py-2.5 file:font-medium file:text-foreground"
            onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])}
            data-testid="import-file"
          />
        </label>
        {sheet ? <p className="mt-2 text-sm text-muted">{sheet.fileName}: {sheet.data.length} row(s), {sheet.headers.length} column(s)</p> : null}
      </Card>

      {sheet && prepared ? (
        <>
          <Card className="space-y-4 p-5">
            <div>
              <h2 className="text-sm font-medium">2. Match your columns to CRM fields</h2>
              <p className="text-sm text-muted">We guessed where we could. Choose &quot;Don&apos;t import&quot; for columns you don&apos;t need. Only Company name is required.</p>
            </div>
            <div className="divide-y divide-border rounded-lg border border-border" data-testid="mapping">
              {sheet.headers.map((h, i) => (
                <div key={i} className="grid items-center gap-2 p-2 sm:grid-cols-[1fr_1fr_1fr]">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{h}</p>
                  </div>
                  <p className="truncate text-xs text-muted sm:text-sm">e.g. {String(sheet.data.find((r) => r[i] !== "" && r[i] !== null)?.[i] ?? "—").slice(0, 40)}</p>
                  <Select
                    aria-label={`Field for column ${h}`}
                    className="h-10"
                    value={mapping[i]}
                    onChange={(e) => {
                      const v = e.target.value as Target;
                      setMapping((m) => m.map((t, j) => (j === i ? v : v && t === v ? "" : t)));
                    }}
                  >
                    <option value="">Don&apos;t import</option>
                    {targets.map((t) => (
                      <option key={t.value} value={t.value}>{t.label}</option>
                    ))}
                  </Select>
                </div>
              ))}
            </div>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium">Stage for rows without a (recognised) stage</span>
              <Select className="h-10 sm:w-64" value={defaultStageId} onChange={(e) => setDefaultStageId(e.target.value)}>
                {stages.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </Select>
            </label>
          </Card>

          <Card className="space-y-3 p-5">
            <h2 className="text-sm font-medium">3. Check and import</h2>
            {!mapping.includes("company_name") ? <Alert>Choose which column holds the company name.</Alert> : null}
            <p className="text-sm" data-testid="import-summary">
              <strong>{prepared.rows.length}</strong> lead{prepared.rows.length === 1 ? "" : "s"} ready to import
              {prepared.skipped.length ? `, ${prepared.skipped.length} row(s) will be skipped (rows ${prepared.skipped.slice(0, 8).map((s) => s.row).join(", ")}${prepared.skipped.length > 8 ? "…" : ""}: ${prepared.skipped[0].reason})` : ""}.
            </p>
            {prepared.warnings.map((w) => (
              <Alert key={w} tone="info">{w}</Alert>
            ))}
            {prepared.rows.length ? (
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-xs">
                  <thead className="bg-zinc-50 text-left text-muted">
                    <tr>
                      <th className="px-2 py-1.5">Company</th>
                      <th className="px-2 py-1.5">Contact</th>
                      <th className="px-2 py-1.5">Stage</th>
                      <th className="px-2 py-1.5">Value</th>
                      <th className="px-2 py-1.5">Follow-up</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {prepared.rows.slice(0, 5).map((r, i) => (
                      <tr key={i}>
                        <td className="px-2 py-1.5">{String(r.company_name)}</td>
                        <td className="px-2 py-1.5">{String(r.contact_name ?? "")}</td>
                        <td className="px-2 py-1.5">{stages.find((s) => s.id === r.stage_id)?.name}</td>
                        <td className="px-2 py-1.5">{r.deal_value === null ? "" : String(r.deal_value)}</td>
                        <td className="px-2 py-1.5">{String(r.next_follow_up ?? "")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {prepared.rows.length > 5 ? <p className="px-2 py-1.5 text-xs text-muted">…and {prepared.rows.length - 5} more</p> : null}
              </div>
            ) : null}
            <Button onClick={runImport} disabled={busy || !prepared.rows.length || !mapping.includes("company_name")} data-testid="import-run">
              {busy ? "Importing…" : `Import ${prepared.rows.length} lead${prepared.rows.length === 1 ? "" : "s"}`}
            </Button>
          </Card>
        </>
      ) : null}
    </div>
  );
}
