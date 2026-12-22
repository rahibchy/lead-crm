"use client";
import Link from "@/components/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { friendlyError } from "@/lib/errors";
import type { Stage } from "@/lib/database.types";
import { Dialog } from "@/components/dialog";
import { PlusIcon } from "@/components/icons";
import { useCurrentProject, type NavProps } from "@/components/nav";
import { Alert, Button, Field, Input, Select, Textarea } from "@/components/ui";

type Dup = { id: string; company_name: string; email: string | null };

/** Floating "+ Lead" button on Home, board and leads list (and the N key on every page). Only company + stage are required. */
export function QuickAdd(props: NavProps) {
  const router = useRouter();
  const { current } = useCurrentProject(props);
  // The floating "+ Lead" button only appears where you'd add leads (Home, board, leads list),
  // so it doesn't cover content on lead pages, settings or the dashboard. The N shortcut works everywhere.
  const pathname = usePathname();
  const showButton = pathname === "/" || /^\/p\/[^/]+\/(board|leads)$/.test(pathname);
  const [open, setOpen] = useState(false);
  const [stages, setStages] = useState<Stage[]>([]);
  const [stageId, setStageId] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [dups, setDups] = useState<Dup[]>([]);
  const [created, setCreated] = useState<{ id: string; name: string; projectId: string } | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  // Keyboard shortcut: N opens quick-add (unless typing somewhere).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key.toLowerCase() !== "n" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName)) return;
      if (document.querySelector("dialog[open]")) return;
      e.preventDefault();
      setOpen(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Load the current project's stages when the dialog opens.
  useEffect(() => {
    if (!open || !current) return;
    let alive = true;
    createClient()
      .from("stages")
      .select("*")
      .eq("project_id", current.id)
      .order("position")
      .then(({ data }) => {
        if (!alive || !data) return;
        setStages(data);
        setStageId((prev) => (data.some((s) => s.id === prev) ? prev : (data.find((s) => s.kind === "open") ?? data[0])?.id ?? ""));
      });
    return () => {
      alive = false;
    };
  }, [open, current]);

  // Hide the "created" toast after a few seconds.
  useEffect(() => {
    if (!created) return;
    const t = setTimeout(() => setCreated(null), 6000);
    return () => clearTimeout(t);
  }, [created]);

  if (!current) return null;
  const stage = stages.find((s) => s.id === stageId);

  async function checkDuplicates(company: string, email: string) {
    if (!current || (!company.trim() && !email.trim())) return setDups([]);
    const supabase = createClient();
    const ors = [];
    const q = (v: string) => `"${v.replace(/["\\%_*]/g, "")}"`; // quoted, no wildcards
    if (company.trim()) ors.push(`company_name.ilike.${q(company.trim())}`);
    if (email.trim()) ors.push(`email.eq.${q(email.trim().toLowerCase())}`);
    const { data } = await supabase.from("leads").select("id, company_name, email").eq("project_id", current.id).or(ors.join(",")).limit(3);
    setDups(data ?? []);
  }

  async function submit(fd: FormData) {
    if (!current) return;
    setError("");
    const company = String(fd.get("company_name") ?? "").trim();
    if (!company) return setError("Enter the company name.");
    if (!stageId) return setError("Pick a stage.");
    const value = String(fd.get("deal_value") ?? "").replace(/[, ]/g, "");
    if (value && (isNaN(Number(value)) || Number(value) < 0)) return setError("Deal value must be a positive number.");
    setSaving(true);
    const { data, error: err } = await createClient()
      .from("leads")
      .insert({
        project_id: current.id,
        stage_id: stageId,
        company_name: company,
        contact_name: String(fd.get("contact_name") ?? "") || null,
        email: String(fd.get("email") ?? "") || null,
        phone: String(fd.get("phone") ?? "") || null,
        deal_value: value ? Number(value) : null,
        next_follow_up: String(fd.get("next_follow_up") ?? "") || null,
        lost_reason: stage?.kind === "lost" ? String(fd.get("lost_reason") ?? "") || null : null,
        board_position: -Date.now() / 1000, // newest on top of its column
      })
      .select("id")
      .single();
    setSaving(false);
    if (err || !data) return setError(friendlyError(err));
    formRef.current?.reset();
    setDups([]);
    setOpen(false);
    setCreated({ id: data.id, name: company, projectId: current.id });
    router.refresh();
  }

  return (
    <>
      {showButton ? (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed right-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 flex h-14 items-center gap-2 rounded-xl bg-brand px-5 font-medium text-foreground shadow-[0_6px_16px_-6px_rgba(9,53,46,0.35)] hover:bg-brand-hover md:bottom-6"
        aria-label="Add lead (shortcut: N)"
        title="Add lead (N)"
      >
        <PlusIcon /> <span>Lead</span>
      </button>
      ) : null}

      {created ? (
        <div role="status" className="fixed inset-x-4 bottom-[calc(8.5rem+env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-sm items-center justify-between gap-3 rounded-xl bg-zinc-900 px-4 py-3 text-sm text-white shadow-lg md:bottom-24">
          <span className="truncate">Added {created.name}</span>
          <Link href={`/p/${created.projectId}/leads/${created.id}`} className="font-semibold text-indigo-300 hover:underline" onClick={() => setCreated(null)}>
            Open
          </Link>
        </div>
      ) : null}

      <Dialog open={open} onClose={() => setOpen(false)} title={`New lead · ${current.name}`}>
        <form ref={formRef} action={submit} className="space-y-4">
          {error ? <Alert>{error}</Alert> : null}
          <Field label="Company name *" htmlFor="qa-company">
            <Input
              id="qa-company"
              name="company_name"
              required
              autoFocus
              maxLength={200}
              onBlur={(e) => checkDuplicates(e.target.value, (formRef.current?.elements.namedItem("email") as HTMLInputElement)?.value ?? "")}
            />
          </Field>
          {dups.length ? (
            <Alert tone="info">
              Possible duplicate:{" "}
              {dups.map((d, i) => (
                <span key={d.id}>
                  {i ? ", " : ""}
                  <Link className="font-medium underline" href={`/p/${current.id}/leads/${d.id}`} onClick={() => setOpen(false)}>
                    {d.company_name}
                  </Link>
                </span>
              ))}
              . You can still add this one.
            </Alert>
          ) : null}
          <Field label="Stage *" htmlFor="qa-stage">
            <Select id="qa-stage" value={stageId} onChange={(e) => setStageId(e.target.value)} required>
              {stages.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </Select>
          </Field>
          {stage?.kind === "lost" ? (
            <Field label="Why was it lost? *" htmlFor="qa-lost">
              <Textarea id="qa-lost" name="lost_reason" required className="min-h-16" />
            </Field>
          ) : null}
          <details className="group rounded-lg border border-border">
            <summary className="cursor-pointer list-none px-3 py-2.5 text-sm font-medium text-link">
              More details (optional)
            </summary>
            <div className="grid gap-3 px-3 pb-3 sm:grid-cols-2">
              <Field label="Contact name" htmlFor="qa-contact"><Input id="qa-contact" name="contact_name" /></Field>
              <Field label="Email" htmlFor="qa-email">
                <Input id="qa-email" name="email" type="email" inputMode="email" onBlur={(e) => checkDuplicates((formRef.current?.elements.namedItem("company_name") as HTMLInputElement)?.value ?? "", e.target.value)} />
              </Field>
              <Field label="Phone" htmlFor="qa-phone"><Input id="qa-phone" name="phone" type="tel" inputMode="tel" /></Field>
              <Field label="Deal value" htmlFor="qa-value"><Input id="qa-value" name="deal_value" inputMode="decimal" /></Field>
              <Field label="Next follow-up" htmlFor="qa-follow"><Input id="qa-follow" name="next_follow_up" type="date" /></Field>
            </div>
          </details>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? "Adding…" : "Add lead"}</Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
