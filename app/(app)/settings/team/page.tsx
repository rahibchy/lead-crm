import { Suspense } from "react";
import { requireAdmin } from "@/lib/auth";
import { Card } from "@/components/ui";
import Loading from "../../loading";
import { AddTeammateForm } from "./add-teammate-form";
import { TeamList } from "./team-list";
import { DigestButton } from "./digest-button";

export const metadata = { title: "Team" };

export default function TeamPage() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-[26px] font-medium tracking-[-0.01em]">Team</h1>
        <p className="text-sm text-muted">
          Add teammates with a temporary password and choose which projects they can see. Admins see every project.
        </p>
      </div>
      <Suspense fallback={<Loading />}>
        <Team />
      </Suspense>
    </div>
  );
}

async function Team() {
  const { supabase, userId } = await requireAdmin();
  const [{ data: profiles }, { data: projects }, { data: members }] = await Promise.all([
    supabase.from("profiles").select("*").order("created_at"),
    supabase.from("projects").select("id, name").eq("archived", false).order("name"),
    supabase.from("project_members").select("project_id, user_id"),
  ]);

  const membership: Record<string, string[]> = {};
  for (const m of members ?? []) (membership[m.user_id] ??= []).push(m.project_id);

  return (
    <>
      <Card className="p-5">
        <AddTeammateForm projects={projects ?? []} />
      </Card>
      <TeamList me={userId} profiles={profiles ?? []} projects={projects ?? []} membership={membership} />
      <Card className="p-5">
        <DigestButton recipients={process.env.DIGEST_RECIPIENTS === "all" ? "all" : "admins"} />
      </Card>
    </>
  );
}
