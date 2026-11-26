import { Suspense } from "react";
import Link from "next/link";
import { getSession } from "@/lib/auth";
import { signOut } from "@/app/(auth)/actions";

// The header frame is static (shows instantly); anything that depends on who is logged in
// streams in behind <Suspense>. Every page checks access itself with requireUser()/requireAdmin().
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="sticky top-0 z-30 border-b border-border bg-surface/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4">
          <Link href="/" className="flex items-center gap-2 font-semibold">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-sm font-bold text-white">L</span>
            <span className="hidden sm:inline">Leads CRM</span>
          </Link>
          <Suspense fallback={<div className="ml-auto h-8 w-32 animate-pulse rounded-md bg-zinc-100" />}>
            <UserNav />
          </Suspense>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">
        {children}
      </main>
    </div>
  );
}

async function UserNav() {
  const session = await getSession();
  const profile = session?.profile;
  if (!profile?.active) return null;
  return (
    <>
      <nav className="ml-2 flex items-center gap-1 text-sm">
        <Link href="/" className="rounded-md px-3 py-2 hover:bg-zinc-100">Home</Link>
        {profile.role === "admin" ? (
          <Link href="/settings/team" className="rounded-md px-3 py-2 hover:bg-zinc-100">Team</Link>
        ) : null}
      </nav>
      <div className="ml-auto flex items-center gap-1 text-sm">
        <Link href="/account" className="max-w-40 truncate rounded-md px-3 py-2 hover:bg-zinc-100" title={profile.email}>
          <span className="sm:hidden">Account</span>
          <span className="hidden sm:inline">{profile.full_name || profile.email}</span>
        </Link>
        <form action={signOut}>
          <button className="whitespace-nowrap rounded-md px-3 py-2 text-muted hover:bg-zinc-100" type="submit">Log out</button>
        </form>
      </div>
    </>
  );
}
