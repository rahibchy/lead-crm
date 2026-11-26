import { Badge } from "@/components/ui";
import { followUpLabel, followUpStatus } from "@/lib/dates";

/** "Today" / "3 days overdue" / "28 Nov" pill for a next follow-up date. */
export function FollowUpBadge({ date, today }: { date: string | null; today: string }) {
  const status = followUpStatus(date, today);
  if (!status || !date) return null;
  const tone = status === "overdue" ? "red" : status === "today" ? "amber" : "neutral";
  return <Badge tone={tone}>{followUpLabel(date, today)}</Badge>;
}

export function initials(name: string) {
  return name
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

export function Avatar({ name, title }: { name: string; title?: string }) {
  return (
    <span
      title={title ?? name}
      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-[10px] font-semibold text-indigo-700"
    >
      {initials(name) || "?"}
    </span>
  );
}
