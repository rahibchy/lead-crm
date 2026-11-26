// Applies every SQL file in supabase/migrations that hasn't been applied yet.
// Usage: npm run db:migrate          (reads DATABASE_URL from .env.local)
import postgres from "postgres";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is missing. Paste it into .env.local (see README, step 'Connect Supabase').");
  process.exit(1);
}

const sql = postgres(url, { max: 1, onnotice: () => {}, prepare: false });
const dir = path.join(process.cwd(), "supabase", "migrations");

try {
  await sql`create schema if not exists internal`;
  await sql`revoke all on schema internal from public`;
  await sql`create table if not exists internal.migrations (name text primary key, applied_at timestamptz not null default now())`;

  const done = new Set((await sql`select name from internal.migrations`).map((r) => r.name as string));
  const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
  let applied = 0;

  for (const file of files) {
    if (done.has(file)) continue;
    const body = await readFile(path.join(dir, file), "utf8");
    process.stdout.write(`Applying ${file} ... `);
    await sql.begin(async (tx) => {
      await tx.unsafe(body);
      await tx`insert into internal.migrations (name) values (${file})`;
    });
    console.log("done");
    applied++;
  }
  console.log(applied ? `Applied ${applied} migration(s).` : "Database is already up to date.");
} catch (err) {
  console.error("\nMigration failed:", (err as Error).message);
  process.exitCode = 1;
} finally {
  await sql.end();
}
