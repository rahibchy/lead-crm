"use client";
import Link from "@/components/link";
import { usePathname } from "next/navigation";
import { cn } from "@/components/ui";

const TABS = [
  { href: "/settings", label: "Projects & currency", match: (p: string) => p === "/settings" || p.startsWith("/settings/projects") },
  { href: "/settings/team", label: "Team", match: (p: string) => p.startsWith("/settings/team") },
  { href: "/account", label: "My account", match: () => false },
];

export function SettingsTabs() {
  const pathname = usePathname();
  return (
    <nav className="-mx-4 flex gap-1 overflow-x-auto border-b border-border px-4 text-sm" aria-label="Settings">
      {TABS.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          className={cn(
            "whitespace-nowrap border-b-2 px-3 py-2.5",
            t.match(pathname) ? "border-fern font-medium text-foreground" : "border-transparent text-muted hover:text-foreground",
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
