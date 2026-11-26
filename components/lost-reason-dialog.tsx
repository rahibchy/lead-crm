"use client";
import { useState } from "react";
import { Dialog } from "@/components/dialog";
import { Button, Field, Textarea } from "@/components/ui";

const SUGGESTIONS = ["Price too high", "Chose a competitor", "No budget", "No response", "Not a fit", "Timing"];

/** Asks why a lead was lost. Moving to Lost is blocked until a reason is given. */
export function LostReasonDialog({
  open,
  company,
  stageName,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  company: string;
  stageName: string;
  onConfirm: (reason: string) => void;
  onCancel: () => void;
}) {
  const [reason, setReason] = useState("");
  const close = () => {
    setReason("");
    onCancel();
  };
  return (
    <Dialog open={open} onClose={close} title={`Why was ${company} lost?`}>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!reason.trim()) return;
          onConfirm(reason.trim());
          setReason("");
        }}
      >
        <div className="flex flex-wrap gap-2">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setReason(s)}
              className="rounded-full border border-border px-3 py-1.5 text-sm hover:bg-zinc-50"
            >
              {s}
            </button>
          ))}
        </div>
        <Field label="Reason (required)" htmlFor="lost-reason">
          <Textarea id="lost-reason" value={reason} onChange={(e) => setReason(e.target.value)} autoFocus required className="min-h-20" />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={close}>Cancel</Button>
          <Button type="submit" variant="danger" disabled={!reason.trim()}>Move to {stageName}</Button>
        </div>
      </form>
    </Dialog>
  );
}
