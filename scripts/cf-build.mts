// Builds the Cloudflare Workers bundle WITHOUT any secrets in it.
//
// The OpenNext adapter copies every value from .env, .env.local, .env.<mode> and .env.<mode>.local
// (for production, development AND test) into the uploaded worker. So during the build we:
//   1. move every .env* file aside (except .env.example),
//   2. write a temporary .env.production with only the public values the browser needs,
//   3. build, then always put the files back and delete the temporary one,
//   4. scan the output and fail if any secret value is found.
// Secrets reach the live app as Cloudflare secrets instead (npm run cf:secrets).
//
// Usage: npm run cf:build -- https://<your-app>.<your-subdomain>.workers.dev
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseEnv } from "node:util";

const HOLD_SUFFIX = ".cf-build-hold";
const TEMP = ".env.production";

// Recover from an interrupted earlier run.
for (const f of readdirSync(".")) {
  if (f.startsWith(".env") && f.endsWith(HOLD_SUFFIX)) {
    const original = f.slice(0, -HOLD_SUFFIX.length);
    if (!existsSync(original)) renameSync(f, original);
  }
}
if (!existsSync(".env.local")) throw new Error(".env.local not found");

const env = parseEnv(readFileSync(".env.local", "utf8")) as Record<string, string>;
const site = (process.argv.find((a) => a.startsWith("https://")) ?? "").replace(/\/$/, "");
if (!site) throw new Error("Pass the live address: npm run cf:build -- https://<your-app>.<your-subdomain>.workers.dev");

const publicVars = {
  NEXT_PUBLIC_SUPABASE_URL: env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  NEXT_PUBLIC_SITE_URL: site,
};

// Values that must never appear in the bundle: secrets from every env file present.
const SECRET_KEYS = ["SUPABASE_SECRET_KEY", "RESEND_API_KEY", "CRON_SECRET", "DATABASE_URL", "SMTP_PASSWORD", "E2E_ADMIN_PASSWORD"];
const envFiles = readdirSync(".").filter((f) => /^\.env(\..+)?$/.test(f) && f !== ".env.example");
const secretValues: [string, string][] = [];
for (const f of envFiles) {
  const vars = parseEnv(readFileSync(f, "utf8")) as Record<string, string>;
  for (const k of SECRET_KEYS) if (vars[k]) secretValues.push([`${k} (${f})`, vars[k]]);
  const pw = vars.DATABASE_URL?.match(/:([^:@/]+)@/)?.[1];
  if (pw) secretValues.push([`database password (${f})`, pw]);
}

const held: string[] = [];
let status = 1;
try {
  for (const f of envFiles) {
    renameSync(f, f + HOLD_SUFFIX);
    held.push(f);
  }
  writeFileSync(TEMP, Object.entries(publicVars).map(([k, v]) => `${k}=${v}`).join("\n") + "\n");
  const r = spawnSync("npx opennextjs-cloudflare build", { stdio: "inherit", shell: true });
  status = r.status ?? 1;
} finally {
  rmSync(TEMP, { force: true });
  for (const f of held) renameSync(f + HOLD_SUFFIX, f);
}
if (status !== 0) process.exit(status);

const hits: string[] = [];
(function walk(dir: string) {
  for (const f of readdirSync(dir)) {
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) walk(p);
    else {
      const text = readFileSync(p, "latin1");
      for (const [name, value] of secretValues) if (text.includes(value)) hits.push(`${name} in ${p}`);
    }
  }
})(".open-next");
if (hits.length) {
  console.error("\nSTOP: secret values found in the build output:\n" + hits.join("\n"));
  rmSync(".open-next", { recursive: true, force: true });
  process.exit(1);
}
console.log(`\nBuild OK for ${site}. No secrets in the bundle (${secretValues.length} values checked, ${envFiles.length} env files kept out).`);
