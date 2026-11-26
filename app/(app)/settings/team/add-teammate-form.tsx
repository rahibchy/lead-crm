"use client";
import { useActionState, useRef, useState } from "react";
import { Alert, Button, Field, Input, Select } from "@/components/ui";
import { addTeammate, type FormState } from "./actions";

export function makePassword() {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint32Array(12));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

export function AddTeammateForm({ projects }: { projects: { id: string; name: string }[] }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [password, setPassword] = useState("");
  const [state, action, pending] = useActionState<FormState, FormData>(async (prev, fd) => {
    const result = await addTeammate(prev, fd);
    if (result.message) {
      formRef.current?.reset();
      setPassword("");
    }
    return result;
  }, {});

  return (
    <form ref={formRef} action={action} className="space-y-4">
      <h2 className="font-semibold">Add a teammate</h2>
      {state.error ? <Alert>{state.error}</Alert> : null}
      {state.message ? <Alert tone="success">{state.message}</Alert> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" htmlFor="tm-name">
          <Input id="tm-name" name="full_name" required maxLength={80} />
        </Field>
        <Field label="Email" htmlFor="tm-email">
          <Input id="tm-email" name="email" type="email" required autoComplete="off" />
        </Field>
        <Field label="Temporary password" htmlFor="tm-password" hint="Share it with them privately; they can change it under Account.">
          <div className="flex gap-2">
            <Input
              id="tm-password"
              name="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <Button type="button" variant="secondary" onClick={() => setPassword(makePassword())}>
              Generate
            </Button>
          </div>
        </Field>
        <Field label="Role" htmlFor="tm-role">
          <Select id="tm-role" name="role" defaultValue="member">
            <option value="member">Member (sees chosen projects)</option>
            <option value="admin">Admin (sees and manages everything)</option>
          </Select>
        </Field>
      </div>
      {projects.length ? (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Projects they can see</legend>
          <div className="flex flex-wrap gap-2">
            {projects.map((p) => (
              <label key={p.id} className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm">
                <input type="checkbox" name="project_ids" value={p.id} className="h-4 w-4 accent-brand" />
                {p.name}
              </label>
            ))}
          </div>
        </fieldset>
      ) : (
        <p className="text-sm text-muted">No projects yet. You can give access to projects later.</p>
      )}
      <Button type="submit" disabled={pending}>{pending ? "Adding…" : "Add teammate"}</Button>
    </form>
  );
}
