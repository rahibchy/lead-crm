"use client";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { createClient } from "@/lib/supabase/client";
import { friendlyError } from "@/lib/errors";
import { keepEdits } from "@/lib/form-merge";
import { formatMoney } from "@/lib/format";
import { formatDateTime, timeAgo } from "@/lib/dates";
import type { Activity, CustomField, Json, Lead, Stage } from "@/lib/database.types";
import type { Person } from "@/lib/workspace";
import { Alert, Badge, Button, Card, Field, Input, Select, Textarea, cn } from "@/components/ui";
import { Dialog } from "@/components/dialog";
import { FollowUpBadge } from "@/components/lead-bits";
import { LostReasonDialog } from "@/components/lost-reason-dialog";

type Props = {
  lead: Lead;
  activities: Activity[];
  stages: Stage[];
  fields: CustomField[];
  owners: Person[];
  people: Person[];
  currency: string;
  timezone: string;
  today: string;
  isAdmin: boolean;
  sources: string[];
  tagOptions: string[];
};

export function LeadView(props: Props) {
  const { lead, stages } = props;
  const stage = stages.find((s) => s.id === lead.stage_id);
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
      <div className="space-y-4">
        <Card className="space-y-3 p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h1 className="break-words text-[26px] font-medium tracking-[-0.01em]">{lead.company_name}</h1>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
                {lead.contact_name ? <span>{lead.contact_name}</span> : null}
                {lead.deal_value ? <span className="font-medium text-foreground">{formatMoney(lead.deal_value, props.currency)}</span> : null}
                <FollowUpBadge date={lead.next_follow_up} today={props.today} />
              </div>
            </div>
            {stage ? (
              <Badge tone={stage.kind === "won" ? "green" : stage.kind === "lost" ? "red" : "brand"}>{stage.name}</Badge>
            ) : null}
          </div>
          <StageControl lead={lead} stages={stages} />
          {lead.email || lead.phone ? (
            <div className="flex flex-wrap gap-2">
              {lead.phone ? (
                <a href={`tel:${lead.phone}`} className="inline-flex h-9 items-center rounded-lg border border-border px-3 text-sm hover:bg-zinc-50">Call {lead.phone}</a>
              ) : null}
              {lead.email ? (
                <a href={`mailto:${lead.email}`} className="inline-flex h-9 max-w-full items-center truncate rounded-lg border border-border px-3 text-sm hover:bg-zinc-50">{lead.email}</a>
              ) : null}
            </div>
          ) : null}
        </Card>

        {/* On phones the note box comes right after the stage, before the long form. */}
        <div className="lg:hidden">
          <NoteComposer leadId={lead.id} idSuffix="m" />
        </div>

        <DetailsForm {...props} />
      </div>

      <aside className="space-y-4">
        <div className="hidden lg:block">
          <NoteComposer leadId={lead.id} idSuffix="d" />
        </div>
        <Timeline activities={props.activities} timezone={props.timezone} />
      </aside>
    </div>
  );
}

// ------------------------------------------------------------------ stage / lost / revive

function StageControl({ lead, stages }: { lead: Lead; stages: Stage[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [lostTarget, setLostTarget] = useState<Stage | null>(null);
  const [reviving, setReviving] = useState(false);
  const current = stages.find((s) => s.id === lead.stage_id);
  const openStages = stages.filter((s) => s.kind !== "lost");
  const [reviveTo, setReviveTo] = useState(openStages[0]?.id ?? "");

  const save = (stageId: string, lostReason?: string) =>
    start(async () => {
      setError("");
      const patch: { stage_id: string; lost_reason?: string } = { stage_id: stageId };
      if (lostReason) patch.lost_reason = lostReason;
      const { error: err } = await createClient().from("leads").update(patch).eq("id", lead.id);
      if (err) setError(friendlyError(err));
      else router.refresh();
    });

  const choose = (stageId: string) => {
    const target = stages.find((s) => s.id === stageId);
    if (!target || stageId === lead.stage_id) return;
    if (target.kind === "lost" && current?.kind !== "lost") setLostTarget(target);
    else save(stageId);
  };

  return (
    <div className="space-y-2">
      {error ? <Alert>{error}</Alert> : null}
      <label className="block text-sm font-medium" htmlFor="stage-select">Stage</label>
      <div className="flex flex-wrap gap-2">
        <Select
          id="stage-select"
          className="h-12 min-w-0 flex-1 text-base font-medium"
          value={lead.stage_id}
          disabled={pending}
          onChange={(e) => choose(e.target.value)}
        >
          {stages.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
              {s.kind === "won" ? " (won)" : s.kind === "lost" ? " (lost)" : ""}
            </option>
          ))}
        </Select>
        {current?.kind === "lost" ? (
          <Button type="button" variant="secondary" className="h-12" onClick={() => setReviving(true)} disabled={pending}>
            Revive
          </Button>
        ) : null}
      </div>
      {current?.kind === "lost" && lead.lost_reason ? (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
          <strong>Lost because:</strong> {lead.lost_reason}
        </p>
      ) : null}

      <LostReasonDialog
        open={Boolean(lostTarget)}
        company={lead.company_name}
        stageName={lostTarget?.name ?? "Lost"}
        onCancel={() => setLostTarget(null)}
        onConfirm={(reason) => {
          if (lostTarget) save(lostTarget.id, reason);
          setLostTarget(null);
        }}
      />

      <Dialog open={reviving} onClose={() => setReviving(false)} title={`Revive ${lead.company_name}`}>
        <div className="space-y-4">
          <p className="text-sm text-muted">Bring this lead back into the pipeline. The revive is recorded in its timeline.</p>
          <Field label="Return it to" htmlFor="revive-to">
            <Select id="revive-to" value={reviveTo} onChange={(e) => setReviveTo(e.target.value)}>
              {openStages.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </Select>
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setReviving(false)}>Cancel</Button>
            <Button
              disabled={!reviveTo}
              onClick={() => {
                save(reviveTo);
                setReviving(false);
              }}
            >
              Revive lead
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}

// ------------------------------------------------------------------ notes

function NoteComposer({ leadId, idSuffix }: { leadId: string; idSuffix: string }) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return (
    <Card className="p-4">
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!body.trim()) return;
          start(async () => {
            setError("");
            const { error: err } = await createClient().from("activities").insert({ lead_id: leadId, type: "note", body: body.trim() });
            if (err) return setError(friendlyError(err));
            setBody("");
            router.refresh();
          });
        }}
      >
        <label htmlFor={`note-${idSuffix}`} className="block text-sm font-medium">Add a note</label>
        {error ? <Alert>{error}</Alert> : null}
        <Textarea
          id={`note-${idSuffix}`}
          className="min-h-20"
          placeholder="Call summary, what they said, what's next…"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) (e.currentTarget.form as HTMLFormElement).requestSubmit();
          }}
        />
        <Button type="submit" disabled={pending || !body.trim()} className="w-full sm:w-auto">
          {pending ? "Saving…" : "Add note"}
        </Button>
      </form>
    </Card>
  );
}

// ------------------------------------------------------------------ timeline

type Change = { field: string; from: string | null; to: string | null };

function describe(a: Activity) {
  const d = (a.data ?? {}) as { from?: string; to?: string; stage?: string; changes?: Change[] };
  switch (a.type) {
    case "created":
      return <>created this lead{d.stage ? <> in <strong>{d.stage}</strong></> : null}</>;
    case "stage_change":
      return <>moved it from <strong>{d.from}</strong> to <strong>{d.to}</strong></>;
    case "lost":
      return <>marked it <strong className="text-red-700">{d.to ?? "Lost"}</strong>{d.from ? <> (was {d.from})</> : null}</>;
    case "revived":
      return <>revived it from <strong>{d.from}</strong> to <strong>{d.to}</strong></>;
    case "field_edit":
      return <>updated {d.changes?.length === 1 ? d.changes[0].field : `${d.changes?.length ?? 0} fields`}</>;
    case "note":
      return <>added a note</>;
  }
}

const clip = (v: string | null) => {
  if (v === null || v === "") return "empty";
  const t = /^-?\d+\.00$/.test(v) ? v.slice(0, -3) : v; // 75000.00 -> 75000
  return t.length > 80 ? `${t.slice(0, 80)}…` : t;
};

function Timeline({ activities, timezone }: { activities: Activity[]; timezone: string }) {
  return (
    <Card className="p-4">
      <h2 className="mb-3 font-semibold">Activity</h2>
      {activities.length === 0 ? <p className="text-sm text-muted">Nothing yet.</p> : null}
      <ol className="space-y-4" data-testid="timeline">
        {activities.map((a) => {
          const d = (a.data ?? {}) as { changes?: Change[] };
          return (
            <li key={a.id} className="relative border-l border-zinc-400/60 pl-4" data-type={a.type}>
              <span aria-hidden className={cn("absolute -left-[5px] top-1 h-[9px] w-[9px] rounded-full border border-foreground", a.type === "note" ? "bg-brand" : a.type === "lost" ? "bg-red-200" : "bg-surface")} />
              <p className="text-sm">
                <strong>{a.actor_name ?? "Someone"}</strong> {describe(a)}
              </p>
              {a.type === "note" || a.type === "lost" ? (
                a.body ? (
                  <p className={cn("mt-1 whitespace-pre-wrap rounded-lg px-3 py-2 text-sm", a.type === "lost" ? "bg-red-50 text-red-900" : "bg-zinc-50")}>
                    {a.type === "lost" ? "Reason: " : ""}
                    {a.body}
                  </p>
                ) : null
              ) : null}
              {a.type === "field_edit" && d.changes?.length ? (
                <ul className="mt-1 space-y-0.5 text-xs text-muted">
                  {d.changes.map((c, i) => (
                    <li key={i}>
                      <span className="font-medium text-foreground">{c.field}:</span> {clip(c.from)} → {clip(c.to)}
                    </li>
                  ))}
                </ul>
              ) : null}
              <time className="mt-0.5 block text-xs text-muted" dateTime={a.created_at} title={formatDateTime(a.created_at, timezone)} suppressHydrationWarning>
                {formatDateTime(a.created_at, timezone)} · {timeAgo(a.created_at, timezone)}
              </time>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

// ------------------------------------------------------------------ details form

type FormValues = Record<string, string>;

function initialValues(lead: Lead, fields: CustomField[]): FormValues {
  const v: FormValues = {
    company_name: lead.company_name,
    contact_name: lead.contact_name ?? "",
    email: lead.email ?? "",
    phone: lead.phone ?? "",
    deal_value: lead.deal_value === null ? "" : String(lead.deal_value),
    source: lead.source ?? "",
    tags: lead.tags.join(", "),
    owner_id: lead.owner_id ?? "",
    next_step: lead.next_step ?? "",
    next_follow_up: lead.next_follow_up ?? "",
    notes: lead.notes ?? "",
  };
  for (const f of fields) {
    const raw = lead.custom?.[f.key];
    v[`custom:${f.key}`] = raw === null || raw === undefined ? "" : String(raw);
  }
  return v;
}

function DetailsForm({ lead, fields, owners, people, isAdmin, sources, tagOptions }: Props) {
  const router = useRouter();
  const initial = useMemo(() => initialValues(lead, fields), [lead, fields]);
  const [values, setValues] = useState(initial);
  // `base` is what the user's edits are measured against; `seen` spots fresh data from the server.
  const [base, setBase] = useState(initial);
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) {
    setSeen(initial);
    setBase(initial);
    setValues(keepEdits(values, base, initial));
  }
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const dirty = Object.keys(values).some((k) => values[k] !== base[k]);
  const set = (k: string) => (e: { target: { value: string } }) => {
    setSaved(false);
    setValues((v) => ({ ...v, [k]: e.target.value }));
  };

  const ownerChoices = owners.some((o) => o.id === lead.owner_id) || !lead.owner_id
    ? owners
    : [...owners, { id: lead.owner_id, name: `${people.find((p) => p.id === lead.owner_id)?.name ?? "Former teammate"} (no access)`, email: "", active: false }];

  function buildPatch() {
    const patch: Record<string, unknown> = {};
    const plain = ["company_name", "contact_name", "email", "phone", "source", "next_step", "next_follow_up", "notes", "owner_id"] as const;
    for (const k of plain) if (values[k] !== base[k]) patch[k] = values[k].trim() === "" ? null : values[k];
    if (values.deal_value !== base.deal_value) {
      const n = values.deal_value.replace(/[, ]/g, "");
      if (n && (isNaN(Number(n)) || Number(n) < 0)) throw new Error("Deal value must be a positive number.");
      patch.deal_value = n ? Number(n) : null;
    }
    if (values.tags !== base.tags) patch.tags = values.tags.split(",").map((t) => t.trim()).filter(Boolean);
    const custom: Record<string, Json> = {}; // only what changed; null clears
    for (const f of fields) {
      const k = `custom:${f.key}`;
      if (values[k] === base[k]) continue;
      const raw = values[k].trim();
      if (!raw) custom[f.key] = null;
      else if (f.type === "number") {
        const n = Number(raw.replace(/[, ]/g, ""));
        if (isNaN(n)) throw new Error(`${f.label} must be a number.`);
        custom[f.key] = n;
      } else custom[f.key] = raw;
    }
    if (patch.company_name === null) throw new Error("Company name can't be empty.");
    return { patch, custom };
  }

  const onSave = () =>
    start(async () => {
      setError("");
      let changes: ReturnType<typeof buildPatch>;
      try {
        changes = buildPatch();
      } catch (e) {
        return setError((e as Error).message);
      }
      const { patch, custom } = changes;
      const hasPatch = Object.keys(patch).length > 0;
      const hasCustom = Object.keys(custom).length > 0;
      if (!hasPatch && !hasCustom) return;
      const supabase = createClient();
      if (hasPatch) {
        const { error: err } = await supabase.from("leads").update(patch as Partial<Lead>).eq("id", lead.id);
        if (err) return setError(friendlyError(err));
      }
      if (hasCustom) {
        const { error: err } = await supabase.rpc("merge_lead_custom", { p_lead: lead.id, p_changes: custom });
        if (err) return setError(friendlyError(err));
      }
      setBase(values);
      setSaved(true);
      router.refresh();
    });

  const onDelete = () =>
    start(async () => {
      const { error: err } = await createClient().from("leads").delete().eq("id", lead.id);
      if (err) return setError(friendlyError(err));
      router.push(`/p/${lead.project_id}/board`);
      router.refresh();
    });

  return (
    <Card className="p-4 sm:p-5">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          onSave();
        }}
      >
        <h2 className="font-semibold">Details</h2>
        {error ? <Alert>{error}</Alert> : null}
        {saved && !dirty ? <Alert tone="success">Saved.</Alert> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Company name *" htmlFor="f-company"><Input id="f-company" value={values.company_name} onChange={set("company_name")} required maxLength={200} /></Field>
          <Field label="Contact name" htmlFor="f-contact"><Input id="f-contact" value={values.contact_name} onChange={set("contact_name")} /></Field>
          <Field label="Email" htmlFor="f-email"><Input id="f-email" type="email" inputMode="email" value={values.email} onChange={set("email")} /></Field>
          <Field label="Phone" htmlFor="f-phone"><Input id="f-phone" type="tel" inputMode="tel" value={values.phone} onChange={set("phone")} /></Field>
          <Field label="Deal value" htmlFor="f-value"><Input id="f-value" inputMode="decimal" value={values.deal_value} onChange={set("deal_value")} /></Field>
          <Field label="Owner" htmlFor="f-owner">
            <Select id="f-owner" value={values.owner_id} onChange={set("owner_id")}>
              <option value="">No owner</option>
              {ownerChoices.map((o) => (
                <option key={o.id} value={o.id}>{o.name}</option>
              ))}
            </Select>
          </Field>
          <Field label="Source" htmlFor="f-source" hint="e.g. Referral, LinkedIn, Inbound">
            <Input id="f-source" list="source-options" value={values.source} onChange={set("source")} />
            <datalist id="source-options">{sources.map((s) => <option key={s} value={s} />)}</datalist>
          </Field>
          <Field label="Tags" htmlFor="f-tags" hint={tagOptions.length ? `Separate with commas. Used: ${tagOptions.slice(0, 6).join(", ")}` : "Separate with commas"}>
            <Input id="f-tags" value={values.tags} onChange={set("tags")} />
          </Field>
          <Field label="Next step" htmlFor="f-next-step"><Input id="f-next-step" value={values.next_step} onChange={set("next_step")} placeholder="e.g. Send proposal" /></Field>
          <Field label="Next follow-up date" htmlFor="f-follow"><Input id="f-follow" type="date" value={values.next_follow_up} onChange={set("next_follow_up")} /></Field>
          {fields.map((f) => (
            <Field key={f.id} label={f.label} htmlFor={`f-custom-${f.key}`}>
              {f.type === "dropdown" ? (
                <Select id={`f-custom-${f.key}`} value={values[`custom:${f.key}`]} onChange={set(`custom:${f.key}`)}>
                  <option value="">—</option>
                  {[...new Set([...f.options, values[`custom:${f.key}`]].filter(Boolean))].map((o) => (
                    <option key={o} value={o}>{o}</option>
                  ))}
                </Select>
              ) : (
                <Input
                  id={`f-custom-${f.key}`}
                  type={f.type === "date" ? "date" : "text"}
                  inputMode={f.type === "number" ? "decimal" : undefined}
                  value={values[`custom:${f.key}`]}
                  onChange={set(`custom:${f.key}`)}
                />
              )}
            </Field>
          ))}
        </div>
        <Field label="Notes" htmlFor="f-notes" hint="Background that stays true. For what happened, add a note to the timeline instead.">
          <Textarea id="f-notes" value={values.notes} onChange={set("notes")} />
        </Field>

        <div className={cn("flex flex-wrap items-center gap-2", dirty && "sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] -mx-4 border-t border-border bg-surface/95 px-4 py-3 backdrop-blur md:static md:mx-0 md:border-0 md:p-0")}>
          <Button type="submit" disabled={pending || !dirty}>{pending ? "Saving…" : "Save changes"}</Button>
          {dirty ? <Button type="button" variant="ghost" onClick={() => { setValues(initial); setBase(initial); }}>Discard</Button> : null}
          {isAdmin ? (
            <Button type="button" variant="ghost" className="ml-auto text-danger" onClick={() => setConfirmDelete(true)}>Delete lead</Button>
          ) : null}
        </div>
      </form>

      <Dialog open={confirmDelete} onClose={() => setConfirmDelete(false)} title={`Delete ${lead.company_name}?`}>
        <div className="space-y-4">
          <p className="text-sm">This permanently deletes the lead and its whole timeline. It can&apos;t be undone. To keep it out of the pipeline instead, move it to Lost.</p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setConfirmDelete(false)}>Cancel</Button>
            <Button variant="danger" disabled={pending} onClick={onDelete}>Delete forever</Button>
          </div>
        </div>
      </Dialog>
    </Card>
  );
}
