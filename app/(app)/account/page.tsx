import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { Alert, Card, SectionLabel } from "@/components/ui";
import Loading from "../loading";
import { NameForm, PasswordForm } from "./forms";

export const metadata = { title: "Account" };

export default function AccountPage({ searchParams }: PageProps<"/account">) {
  return (
    <div className="mx-auto max-w-lg space-y-6">
      <SectionLabel>Account</SectionLabel>
        <h1 className="text-[26px] font-medium tracking-[-0.01em]">Your account</h1>
      <Suspense fallback={<Loading />}>
        <Account searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Account({ searchParams }: { searchParams: PageProps<"/account">["searchParams"] }) {
  const { profile } = await requireUser();
  const { reset } = await searchParams;
  return (
    <>
      {reset ? <Alert tone="info">You&apos;re logged in from the reset link. Choose a new password below.</Alert> : null}
      <Card className="p-5 space-y-1">
        <p className="text-sm text-muted">Email</p>
        <p className="font-medium">{profile.email}</p>
        <p className="pt-2 text-sm text-muted">Role</p>
        <p className="font-medium capitalize">{profile.role}</p>
      </Card>
      <Card className="p-5">
        <NameForm name={profile.full_name} />
      </Card>
      <Card className="p-5">
        <PasswordForm />
      </Card>
    </>
  );
}
