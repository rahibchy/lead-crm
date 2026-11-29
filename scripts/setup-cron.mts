// Stores the digest URL + secret in Supabase Vault so the daily 08:00 job can call the app.
// Usage (after deploying): npm run cron:setup -- https://<your-app>.<your-subdomain>.workers.dev
//        npm run cron:setup -- https://<your-app>.<your-subdomain>.workers.dev --run-now   (also fires it once, to test)
import postgres from "postgres";

const site = (process.argv.find((a) => a.startsWith("http")) ?? process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/$/, "");
const secret = process.env.CRON_SECRET;
if (!site.startsWith("https://")) {
  console.error("Give your deployed address, e.g.: npm run cron:setup -- https://<your-app>.<your-subdomain>.workers.dev");
  process.exit(1);
}
if (!secret) {
  console.error("CRON_SECRET is missing from .env.local");
  process.exit(1);
}

const sql = postgres(process.env.DATABASE_URL!, { max: 1, prepare: false, onnotice: () => {} });
async function upsertSecret(name: string, value: string) {
  const [row] = await sql`select id from vault.secrets where name = ${name}`;
  if (row) await sql`select vault.update_secret(${row.id}, ${value})`;
  else await sql`select vault.create_secret(${value}, ${name})`;
}

try {
  await upsertSecret("crm_digest_url", `${site}/api/cron/digest`);
  await upsertSecret("crm_cron_secret", secret);
  const [job] = await sql`select schedule, active from cron.job where jobname = 'crm-daily-digest'`;
  console.log(`Daily digest will call ${site}/api/cron/digest at ${job?.schedule} UTC (08:00 Dhaka). Active: ${job?.active}`);
  if (process.argv.includes("--run-now")) {
    const [{ call_digest: id }] = await sql`select internal.call_digest()`;
    // pg_net sends asynchronously; wait for the response.
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 2000));
      const [res] = await sql`select status_code, content::text as body, error_msg from net._http_response where id = ${id}`;
      if (res) {
        console.log(`Test run: HTTP ${res.status_code ?? "-"} ${res.error_msg ?? ""}`);
        console.log(String(res.body ?? "").slice(0, 600));
        break;
      }
    }
  }
} finally {
  await sql.end();
}
