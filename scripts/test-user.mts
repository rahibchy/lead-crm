// Creates or deletes a temporary admin used for automated browser tests.
// Credentials are written to .env.test.local (git-ignored), never printed.
// Usage: node --env-file=.env.local scripts/test-user.mts create|delete
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import { readFile, rm, writeFile } from "node:fs/promises";

const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const FILE = ".env.test.local";
const mode = process.argv[2];

if (mode === "create") {
  const email = "e2e-admin@crm-test.invalid";
  const password = `E2e-${randomBytes(9).toString("base64url")}`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: "Test Admin" },
    app_metadata: { crm_invited: true },
  });
  if (error) throw error;
  await admin.from("profiles").update({ role: "admin", active: true }).eq("id", data.user.id);
  await writeFile(FILE, `E2E_ADMIN_EMAIL=${email}\nE2E_ADMIN_PASSWORD=${password}\n`);
  console.log(`Test admin created; credentials in ${FILE}`);
} else if (mode === "delete") {
  // Remove every test account (anything @crm-test.invalid) and any projects they created.
  const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const ids = (data?.users ?? []).filter((u) => u.email?.endsWith("@crm-test.invalid")).map((u) => u.id);
  if (ids.length) await admin.from("projects").delete().in("created_by", ids);
  for (const id of ids) await admin.auth.admin.deleteUser(id);
  await rm(FILE, { force: true });
  console.log(`Removed ${ids.length} test account(s).`);
} else if (mode === "show-email") {
  console.log((await readFile(FILE, "utf8")).split("\n")[0]);
} else {
  console.log("Usage: create | delete");
}
