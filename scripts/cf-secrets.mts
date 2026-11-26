// Copies the server-only secrets from .env.local to Cloudflare as encrypted Worker secrets.
// Values are sent straight to Cloudflare (via wrangler, over stdin) and never printed.
// Usage: npm run cf:secrets
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";

const env = parseEnv(readFileSync(".env.local", "utf8")) as Record<string, string>;
const names = ["SUPABASE_SECRET_KEY", "RESEND_API_KEY", "CRON_SECRET"];
for (const name of names) {
  if (!env[name]) {
    console.error(`${name} is empty in .env.local`);
    process.exit(1);
  }
  const r = spawnSync(`npx wrangler secret put ${name}`, { input: env[name], shell: true, stdio: ["pipe", "inherit", "inherit"] });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
console.log(`Stored ${names.length} secrets in Cloudflare.`);
