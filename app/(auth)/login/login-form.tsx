"use client";
import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { Alert, Button, Field, Input } from "@/components/ui";
import { signIn, type FormState } from "../actions";

const notices: Record<string, string> = {
  removed: "Your access has been removed. Ask your admin if this is a mistake.",
  "link-expired": "That reset link didn't work. It expires after an hour, can be used once, and must be opened in the same browser where you asked for it. Request a new one below.",
};

export function LoginForm() {
  const params = useSearchParams();
  const next = params.get("next") ?? "";
  const notice = notices[params.get("error") ?? ""];
  const [state, action, pending] = useActionState<FormState & { email?: string }, FormData>(async (prev, fd) => {
    const result = await signIn(prev, fd);
    return { ...result, email: String(fd.get("email") ?? "") };
  }, {});

  return (
    <form action={action} className="space-y-4">
      {state.error ? <Alert>{state.error}</Alert> : notice ? <Alert>{notice}</Alert> : null}
      <input type="hidden" name="next" value={next} />
      <Field label="Email" htmlFor="email">
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          autoFocus
          defaultValue={state.email}
          key={state.email}
        />
      </Field>
      <Field label="Password" htmlFor="password">
        <Input id="password" name="password" type="password" autoComplete="current-password" required />
      </Field>
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Logging in…" : "Log in"}
      </Button>
    </form>
  );
}
