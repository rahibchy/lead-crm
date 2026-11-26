"use client";
import { useEffect } from "react";
import Link from "@/components/link";
import { usePathname, useRouter } from "next/navigation";
import { BoardIcon, ChartIcon, HomeIcon, ListIcon, SettingsIcon, UserIcon } from "@/components/icons";
import { cn } from "@/components/ui";

export type NavProject = { id: string; name: string; archived: boolean };
export type NavProps = { projects: NavProject[]; savedProject: string | null; isAdmin: boolean };

const PROJECT_SECTIONS = ["board", "leads", "dashboard", "import"];

/** Current project: the one in the URL, else the last one used, else the first. */
export function useCurrentProject({ projects, savedProject }: NavProps) {
  const pathname = usePathname();
  const m = pathname.match(/^\/p\/([^/]+)(?:\/([^/]+))?/);
  const inSettings = pathname.match(/^\/settings\/projects\/([^/]+)/)?.[1];
  const fromUrl = m?.[1] ?? inSettings;
  const section = m?.[2] && PROJECT_SECTIONS.includes(m[2]) ? m[2] : "board";
  const active = projects.filter((p) => !p.archived);
  const current =
    projects.find((p) => p.id === fromUrl) ?? active.find((p) => p.id === savedProject) ?? active[0] ?? null;
  return { pathname, current, section, inSettings: Boolean(inSettings) };
}

export function ProjectSwitcher(props: NavProps) {
  const router = useRouter();
  const { current, section, inSettings } = useCurrentProject(props);
  if (!props.projects.length) return null;
  return (
    <select
      aria-label="Project"
      className="h-9 max-w-44 truncate rounded-lg border border-border bg-surface pl-2 pr-7 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-fern/30 sm:max-w-60"
      value={current?.id ?? ""}
      onChange={(e) => {
        if (e.target.value === "__manage") router.push("/settings");
        else if (inSettings) router.push(`/settings/projects/${e.target.value}`);
        else router.push(`/p/${e.target.value}/${section}`);
      }}
    >
      {props.projects.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
          {p.archived ? " (archived)" : ""}
        </option>
      ))}
      {props.isAdmin ? <option value="__manage">Manage projects…</option> : null}
    </select>
  );
}

function links(props: NavProps, currentId: string | null) {
  const p = currentId ? `/p/${currentId}` : null;
  return [
    { href: "/", label: "Home", icon: HomeIcon, match: (path: string) => path === "/" },
    ...(p
      ? [
          { href: `${p}/board`, label: "Board", icon: BoardIcon, match: (path: string) => path.endsWith("/board") },
          { href: `${p}/leads`, label: "Leads", icon: ListIcon, match: (path: string) => /\/leads(\/|$)/.test(path) },
          { href: `${p}/dashboard`, label: "Dashboard", icon: ChartIcon, match: (path: string) => path.endsWith("/dashboard") },
        ]
      : []),
    props.isAdmin
      ? { href: "/settings", label: "Settings", icon: SettingsIcon, match: (path: string) => path.startsWith("/settings") }
      : { href: "/account", label: "Account", icon: UserIcon, match: (path: string) => path === "/account" },
  ];
}

/** Text links in the header (tablet/desktop). */
export function TopLinks(props: NavProps) {
  const { pathname, current } = useCurrentProject(props);
  return (
    <nav className="hidden items-center gap-1 text-sm md:flex">
      {links(props, current?.id ?? null).map((l) => (
        <Link
          key={l.label}
          href={l.href}
          className={cn("rounded-lg px-3 py-1.5 text-[13px] text-zinc-700 hover:bg-zinc-100 hover:text-foreground", l.match(pathname) && "bg-surface font-medium text-foreground hairline")}
        >
          {l.label}
        </Link>
      ))}
    </nav>
  );
}

/** Tab bar fixed to the bottom of the screen on phones. */
export function BottomNav(props: NavProps) {
  const { pathname, current } = useCurrentProject(props);
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      aria-label="Main"
    >
      <ul className="flex">
        {links(props, current?.id ?? null).map((l) => {
          const active = l.match(pathname);
          return (
            <li key={l.label} className="flex-1">
              <Link
                href={l.href}
                className={cn(
                  "flex h-14 flex-col items-center justify-center gap-0.5 text-[11px]",
                  active ? "text-link font-semibold" : "text-muted",
                )}
              >
                <l.icon />
                {l.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Remembers the project being viewed so the nav opens it next time. */
export function RememberProject() {
  const pathname = usePathname();
  const id = pathname.match(/^\/p\/([0-9a-f-]{36})/)?.[1];
  useEffect(() => {
    if (id && !document.cookie.includes(`crm_project=${id}`)) {
      document.cookie = `crm_project=${id}; path=/; max-age=31536000; samesite=lax`;
    }
  }, [id]);
  return null;
}
