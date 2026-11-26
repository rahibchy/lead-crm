import { Suspense } from "react";
import Link from "@/components/link";
import { cookies } from "next/headers";
import { getSession } from "@/lib/auth";
import { getProjects } from "@/lib/data";
import { signOut } from "@/app/(auth)/actions";
import { BottomNav, ProjectSwitcher, RememberProject, TopLinks, type NavProps } from "@/components/nav";
import { QuickAdd } from "@/components/quick-add";
import { Logo } from "@/components/logo";

// The header frame is static (shows instantly); anything that depends on who is logged in
// streams in behind <Suspense>. Every page checks access itself with requireUser()/requireAdmin().
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-2 px-4">
          <Link href="/" className="flex shrink-0 items-center" aria-label="Trellis home">
            <span className="lg:hidden"><Logo size={30} showText={false} /></span>
            <span className="hidden lg:inline-flex"><Logo size={30} /></span>
          </Link>
          <Suspense fallback={<div className="ml-2 h-9 w-40 animate-pulse rounded-lg bg-zinc-100" />}>
            <Header />
          </Suspense>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-6 pb-24 md:pb-8">{children}</main>
      <Suspense>
        <Footer />
      </Suspense>
    </div>
  );
}

async function navProps(): Promise<NavProps | null> {
  const session = await getSession();
  if (!session?.profile?.active) return null;
  const [projects, jar] = await Promise.all([getProjects(), cookies()]);
  return {
    projects: projects.map(({ id, name, archived }) => ({ id, name, archived })),
    savedProject: jar.get("crm_project")?.value ?? null,
    isAdmin: session.profile.role === "admin",
  };
}

async function Header() {
  const props = await navProps();
  if (!props) return null;
  const session = await getSession();
  const profile = session!.profile!;
  return (
    <>
      <div className="ml-1 min-w-0">
        <ProjectSwitcher {...props} />
      </div>
      <TopLinks {...props} />
      <div className="ml-auto flex items-center gap-1 text-sm">
        <Link
          href="/account"
          className="hidden max-w-40 truncate rounded-lg px-3 py-2 text-[13px] hover:bg-zinc-100 md:block"
          title={profile.email}
        >
          {profile.full_name || profile.email}
        </Link>
        <form action={signOut}>
          <button className="whitespace-nowrap rounded-md px-3 py-2 text-muted hover:bg-zinc-100" type="submit">
            Log out
          </button>
        </form>
      </div>
    </>
  );
}

async function Footer() {
  const props = await navProps();
  return props ? (
    <>
      <BottomNav {...props} />
      <QuickAdd {...props} />
      <RememberProject />
    </>
  ) : null;
}
