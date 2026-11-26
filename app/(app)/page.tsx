import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { Card } from "@/components/ui";
import Loading from "./loading";

export default function HomePage() {
  return (
    <Suspense fallback={<Loading />}>
      <Home />
    </Suspense>
  );
}

async function Home() {
  const { profile } = await requireUser();
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Hi {profile.full_name.split(" ")[0] || "there"}</h1>
      <Card className="p-5 text-sm text-muted">Your follow-ups for today and overdue leads will appear here.</Card>
    </div>
  );
}
