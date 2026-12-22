// Demo data: one project ("Demo project") with 10 sample leads across all stages.
//   npm run seed          -> add it (skips if a demo project already exists)
//   npm run seed:remove   -> delete every demo project and its leads/history
import { createClient } from "@supabase/supabase-js";

const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const remove = process.argv.includes("--remove");

if (remove) {
  const { data, error } = await admin.from("projects").delete().eq("is_demo", true).select("name");
  if (error) throw error;
  console.log(data?.length ? `Removed ${data.length} demo project(s) and all their leads.` : "No demo project found.");
  process.exit(0);
}

const { data: existing } = await admin.from("projects").select("id").eq("is_demo", true).limit(1);
if (existing?.length) {
  console.log("A demo project already exists. Run `npm run seed:remove` first to recreate it.");
  process.exit(0);
}

// Owner for the sample leads: the first active admin (you).
const { data: owner } = await admin
  .from("profiles")
  .select("id, full_name")
  .eq("role", "admin")
  .eq("active", true)
  .order("created_at")
  .limit(1)
  .maybeSingle();
if (!owner) throw new Error("Create your admin login first (docs/OPERATIONS.md, section 2).");

const { data: project, error: pErr } = await admin.from("projects").insert({ name: "Demo project", is_demo: true }).select().single();
if (pErr) throw pErr;
await admin.from("custom_fields").insert({
  project_id: project.id,
  key: "industry",
  label: "Industry",
  type: "dropdown",
  options: ["Fintech", "Retail", "Healthcare", "Manufacturing", "Education"],
  position: 0,
});
const { data: stages } = await admin.from("stages").select("id, name, kind").eq("project_id", project.id).order("position");
const stage = (kind: string, n = 0) => stages!.filter((s) => (kind === "open" ? s.kind === "open" : s.kind === kind))[n]!.id;

const day = (offset: number) => {
  const d = new Date(Date.now() + 6 * 3600 * 1000); // Dhaka (UTC+6)
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};

const leads = [
  { company_name: "Bengal Bites Ltd", contact_name: "Farhana Akter", email: "farhana@bengalbites.example", phone: "+8801711000001", deal_value: 120000, source: "Referral", tags: ["food", "hot"], stage_id: stage("open", 0), next_step: "Intro call", next_follow_up: day(0), industry: "Retail" },
  { company_name: "Padma Logistics", contact_name: "Rafiq Hasan", email: "rafiq@padmalogistics.example", phone: "+8801711000002", deal_value: 250000, source: "LinkedIn", tags: ["logistics"], stage_id: stage("open", 0), next_step: "Send deck", next_follow_up: day(-2), industry: "Manufacturing" },
  { company_name: "Sundarban Health", contact_name: "Dr. Nusrat Jahan", email: "nusrat@sundarbanhealth.example", phone: "+8801711000003", deal_value: 400000, source: "Inbound", tags: ["healthcare"], stage_id: stage("open", 1), next_step: "Demo with ops team", next_follow_up: day(1), industry: "Healthcare" },
  { company_name: "Dhaka Pay", contact_name: "Imran Chowdhury", email: "imran@dhakapay.example", phone: "+8801711000004", deal_value: 600000, source: "Event", tags: ["fintech", "hot"], stage_id: stage("open", 1), next_step: "Follow up on demo questions", next_follow_up: day(0), industry: "Fintech" },
  { company_name: "Meghna Textiles", contact_name: "Shahana Begum", email: "shahana@meghnatextiles.example", phone: "+8801711000005", deal_value: 350000, source: "Referral", tags: ["textiles"], stage_id: stage("open", 2), next_step: "Send revised quote", next_follow_up: day(-1), industry: "Manufacturing" },
  { company_name: "Chittagong Edu", contact_name: "Tanvir Ahmed", email: "tanvir@ctgedu.example", phone: "+8801711000006", deal_value: 180000, source: "Website", tags: ["education"], stage_id: stage("open", 2), next_step: "Contract review", next_follow_up: day(3), industry: "Education" },
  { company_name: "Rupali Retail", contact_name: "Sadia Islam", email: "sadia@rupaliretail.example", phone: "+8801711000007", deal_value: 220000, source: "LinkedIn", tags: ["retail"], stage_id: stage("won"), next_step: "Kick-off meeting", next_follow_up: day(7), industry: "Retail" },
  { company_name: "Jamuna Finance", contact_name: "Kamal Uddin", email: "kamal@jamunafinance.example", phone: "+8801711000008", deal_value: 500000, source: "Referral", tags: ["fintech"], stage_id: stage("won"), next_step: null, next_follow_up: null, industry: "Fintech" },
  { company_name: "Sylhet Tea Co", contact_name: "Nadia Rahman", email: "nadia@sylhettea.example", phone: "+8801711000009", deal_value: 90000, source: "Cold email", tags: ["food"], stage_id: stage("lost"), lost_reason: "Chose a competitor", next_step: null, next_follow_up: null, industry: "Retail" },
  { company_name: "Karnaphuli Motors", contact_name: "Arif Hossain", email: "arif@karnaphuli.example", phone: "+8801711000010", deal_value: 300000, source: "Event", tags: ["auto"], stage_id: stage("lost"), lost_reason: "No budget this year", next_step: "Check back in Q3", next_follow_up: day(60), industry: "Manufacturing" },
];

const rows = leads.map(({ industry, ...l }, i) => ({
  ...l,
  project_id: project.id,
  owner_id: owner.id,
  custom: { industry },
  board_position: i,
}));
const { data: inserted, error: lErr } = await admin.from("leads").insert(rows).select("id, company_name");
if (lErr) throw lErr;

await admin.from("activities").insert(
  inserted!.slice(0, 4).map((l) => ({
    lead_id: l.id,
    project_id: project.id,
    type: "note" as const,
    body: `Sample note: first conversation with ${l.company_name} went well.`,
  })),
);

console.log(`Created "Demo project" with ${inserted!.length} sample leads (owner: ${owner.full_name || "admin"}).`);
console.log("Remove it any time with: npm run seed:remove");
