"use client";
import { useState, useTransition } from "react";
import type { Profile } from "@/lib/database.types";
import { Alert, Badge, Button, Card, Input, Select } from "@/components/ui";
import { resetPassword, setAccess, setProjects, setRole, type FormState } from "./actions";
import { makePassword } from "./add-teammate-form";

type Props = {
  me: string;
  profiles: Profile[];
  projects: { id: string; name: string }[];
  membership: Record<string, string[]>;
};

export function TeamList({ me, profiles, projects, membership }: Props) {
  return (
    <Card className="divide-y divide-border">
      <h2 className="px-5 py-4 font-semibold">People ({profiles.length})</h2>
      {profiles.map((p) => (
        <Person key={p.id} person={p} isMe={p.id === me} projects={projects} projectIds={membership[p.id] ?? []} />
      ))}
    </Card>
  );
}

function Person({
  person,
  isMe,
  projects,
  projectIds,
}: {
  person: Profile;
  isMe: boolean;
  projects: { id: string; name: string }[];
  projectIds: string[];
}) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<FormState>({});
  const [selected, setSelected] = useState<string[]>(projectIds);
  const [newPassword, setNewPassword] = useState<string | null>(null);
  const run = (fn: () => Promise<FormState>) => start(async () => setResult(await fn()));
  const projectsChanged = selected.slice().sort().join() !== projectIds.slice().sort().join();

  return (
    <div className="space-y-3 px-5 py-4" data-testid={`person-${person.email}`}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">
            {person.full_name || person.email} {isMe ? <span className="text-muted">(you)</span> : null}
          </p>
          <p className="truncate text-sm text-muted">{person.email}</p>
        </div>
        {person.active ? <Badge tone="green">Active</Badge> : <Badge tone="red">No access</Badge>}
        <Select
          aria-label={`Role for ${person.email}`}
          className="h-9 w-auto"
          value={person.role}
          disabled={pending || isMe}
          onChange={(e) => run(() => setRole(person.id, e.target.value as "admin" | "member"))}
        >
          <option value="member">Member</option>
          <option value="admin">Admin</option>
        </Select>
      </div>

      {result.error ? <Alert>{result.error}</Alert> : null}
      {result.message ? <Alert tone="success">{result.message}</Alert> : null}

      {person.role === "member" && projects.length ? (
        <div className="space-y-2">
          <p className="text-sm font-medium">Projects</p>
          <div className="flex flex-wrap gap-2">
            {projects.map((pr) => (
              <label key={pr.id} className="flex items-center gap-2 rounded-lg border border-border px-3 py-1.5 text-sm">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-brand"
                  checked={selected.includes(pr.id)}
                  onChange={(e) =>
                    setSelected((s) => (e.target.checked ? [...s, pr.id] : s.filter((id) => id !== pr.id)))
                  }
                />
                {pr.name}
              </label>
            ))}
          </div>
          {projectsChanged ? (
            <Button size="sm" disabled={pending} onClick={() => run(() => setProjects(person.id, selected))}>
              Save projects
            </Button>
          ) : null}
        </div>
      ) : null}

      {!isMe ? (
        <div className="flex flex-wrap items-center gap-2">
          {person.active ? (
            <Button
              size="sm"
              variant="danger"
              disabled={pending}
              onClick={() => {
                if (confirm(`Remove access for ${person.email}? They will be logged out and can't log in again.`))
                  run(() => setAccess(person.id, false));
              }}
            >
              Remove access
            </Button>
          ) : (
            <Button size="sm" variant="secondary" disabled={pending} onClick={() => run(() => setAccess(person.id, true))}>
              Give access
            </Button>
          )}
          {newPassword === null ? (
            <Button size="sm" variant="ghost" disabled={pending} onClick={() => setNewPassword(makePassword())}>
              Set new password
            </Button>
          ) : (
            <div className="flex w-full flex-wrap gap-2 sm:w-auto">
              <Input
                aria-label="New password"
                className="h-9 w-48"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                minLength={8}
              />
              <Button
                size="sm"
                disabled={pending}
                onClick={() =>
                  run(async () => {
                    const r = await resetPassword(person.id, newPassword);
                    if (r.message) setNewPassword(null);
                    return r;
                  })
                }
              >
                Save password
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setNewPassword(null)}>
                Cancel
              </Button>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
