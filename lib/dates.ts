export const DEFAULT_TZ = "Asia/Dhaka";

/** Today's calendar date (YYYY-MM-DD) in the given time zone (not the server's). */
export function todayIn(tz = DEFAULT_TZ, now = new Date()): string {
  const fmt = (zone: string) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  try {
    return fmt(tz);
  } catch {
    return fmt(DEFAULT_TZ); // unknown time zone name: fall back instead of breaking every page
  }
}

export type FollowUpStatus = "overdue" | "today" | "upcoming" | null;

export function followUpStatus(date: string | null | undefined, today: string): FollowUpStatus {
  if (!date) return null;
  if (date < today) return "overdue";
  if (date === today) return "today";
  return "upcoming";
}

/** "2026-11-26" -> "26 Nov 2026" (a calendar date; no time zone shifting). */
export function formatDate(date: string | null | undefined, opts: { year?: boolean } = { year: true }) {
  if (!date) return "";
  const [y, m, d] = date.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    ...(opts.year ? { year: "numeric" } : {}),
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

/** Timestamp -> "26 Nov 2026, 3:45 pm" in the workspace time zone. */
export function formatDateTime(iso: string, tz = DEFAULT_TZ) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: tz,
  }).format(new Date(iso));
}

/** "just now", "5 min ago", "3 h ago", "2 days ago", then the date. */
export function timeAgo(iso: string, tz = DEFAULT_TZ, now = Date.now()) {
  const s = Math.round((now - new Date(iso).getTime()) / 1000);
  if (s < 45) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  if (s < 86400 * 7) return `${Math.round(s / 86400)} day${Math.round(s / 86400) === 1 ? "" : "s"} ago`;
  return formatDateTime(iso, tz).replace(/, \d.*$/, "");
}

/** Short relative label for follow-up dates: "Today", "Tomorrow", "3 days overdue", "28 Nov". */
export function followUpLabel(date: string, today: string) {
  const diff = Math.round((Date.parse(date) - Date.parse(today)) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  if (diff < 0) return `${-diff} days overdue`;
  return formatDate(date, { year: false });
}
