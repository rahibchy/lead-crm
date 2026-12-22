"use client";
import { useState, useTransition } from "react";
import { Alert, Button } from "@/components/ui";
import { sendDigestNow, type FormState } from "./actions";

export function DigestButton({ recipients }: { recipients: "admins" | "all" }) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<FormState>({});
  return (
    <div className="space-y-3">
      <h2 className="font-semibold">Daily digest email</h2>
      <p className="text-sm text-muted">
        Every day at 08:00 (Dhaka) each {recipients === "all" ? "teammate" : "admin"} gets an email listing their overdue and
        today&apos;s follow-ups. {recipients === "admins" ? "Teammates are not emailed until a domain is set up (see docs/OPERATIONS.md)." : ""}
      </p>
      {result.error ? <Alert>{result.error}</Alert> : null}
      {result.message ? <Alert tone="success">{result.message}</Alert> : null}
      <Button variant="secondary" disabled={pending} onClick={() => start(async () => setResult(await sendDigestNow()))}>
        {pending ? "Sending…" : "Send digest now"}
      </Button>
    </div>
  );
}
