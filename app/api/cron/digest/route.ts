import { NextResponse, type NextRequest } from "next/server";
import { runDigest } from "@/lib/digest";

export const maxDuration = 60;

// Called daily at 08:00 Asia/Dhaka by Supabase (pg_cron) and, as a backup, by Vercel Cron.
// Both send "Authorization: Bearer <CRON_SECRET>". Each person gets at most one digest per day.
async function handle(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const force = request.nextUrl.searchParams.get("force") === "1";
  const report = await runDigest({ force });
  return NextResponse.json(report, { status: report.failed.length ? 500 : 200 });
}

export const GET = handle;
export const POST = handle;
