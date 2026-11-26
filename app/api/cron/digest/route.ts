import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { runDigest } from "@/lib/digest";

export const maxDuration = 60;

function authorised(header: string | null) {
  const secret = process.env.CRON_SECRET;
  if (!secret || !header) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

// Called daily at 08:00 Asia/Dhaka by Supabase (pg_cron) and, as a backup, by Vercel Cron.
// Both send "Authorization: Bearer <CRON_SECRET>". Each person gets at most one digest per day.
// Always answers 200 with a report (sent / skipped / failed per person).
async function handle(request: NextRequest) {
  if (!authorised(request.headers.get("authorization"))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const force = request.nextUrl.searchParams.get("force") === "1";
  const report = await runDigest({ force });
  return NextResponse.json(report);
}

export const GET = handle;
export const POST = handle;
