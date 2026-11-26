// Creates (or removes) temporary projects for live testing:
//   "ZZ Acceptance Test"  - small project with an Industry dropdown and a few leads
//   "ZZ Load Test 200"    - 200 realistic leads (about two years of volume; CPU check)
// Usage: node --env-file=.env.local scripts/load-test-data.mts create|remove
import { createClient } from "@supabase/supabase-js";

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const NAMES = ["ZZ Acceptance Test", "ZZ Load Test 200"];
const REMOVE = [...NAMES, "ZZ Load Test 1000"];

if (process.argv[2] === "remove") {
  const { data, error } = await db.from("projects").delete().in("name", REMOVE).select("name");
  if (error) throw error;
  console.log(`Removed: ${(data ?? []).map((p) => p.name).join(", ") || "nothing"} (with all their leads and history)`);
  process.exit(0);
}

const { data: owner } = await db.from("profiles").select("id").eq("role", "admin").eq("active", true).order("created_at").limit(1).single();
const day = (offset: number) => {
  const d = new Date(Date.now() + 6 * 3600e3);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
};
const industries = ["Fintech", "Retail", "Healthcare", "Manufacturing", "Education"];

async function makeProject(name: string, withIndustry = true) {
  await db.from("projects").delete().eq("name", name);
  const { data: p, error } = await db.from("projects").insert({ name }).select().single();
  if (error) throw error;
  if (withIndustry) await db.from("custom_fields").insert({ project_id: p.id, key: "industry", label: "Industry", type: "dropdown", options: industries });
  const { data: stages } = await db.from("stages").select("id, name, kind").eq("project_id", p.id).order("position");
  return { project: p, stages: stages! };
}

// Small acceptance project
{
  const { project, stages } = await makeProject(NAMES[0], false); // test 5 adds Industry through the UI
  const s = (n: string) => stages.find((x) => x.name === n)!.id;
  await db.from("leads").insert([
    { project_id: project.id, stage_id: s("Demo"), company_name: "Accept Demo Co", owner_id: owner!.id, deal_value: 100000, next_follow_up: day(0), next_step: "Run the demo", board_position: 0 },
    { project_id: project.id, stage_id: s("Outreach"), company_name: "Accept Outreach Co", owner_id: owner!.id, deal_value: 50000, board_position: 1 },
    { project_id: project.id, stage_id: s("Negotiation"), company_name: "Accept Negotiation Co", owner_id: owner!.id, deal_value: 200000, next_follow_up: day(-1), board_position: 2 },
  ]);
  console.log(`${NAMES[0]}: ${project.id}`);
}

// 200-lead project
{
  const { project, stages } = await makeProject(NAMES[1]);
  const weights = [0.35, 0.2, 0.15, 0.15, 0.15]; // Outreach, Demo, Negotiation, Onboarded, Lost
  const pick = (i: number) => {
    let x = ((i * 7919) % 1000) / 1000, k = 0;
    while (x > weights[k] && k < weights.length - 1) x -= weights[k++];
    return stages[k];
  };
  const rows = Array.from({ length: 200 }, (_, i) => {
    const st = pick(i);
    return {
      project_id: project.id,
      stage_id: st.id,
      company_name: `Load Test Company ${String(i + 1).padStart(4, "0")} Ltd`,
      contact_name: `Contact Person ${i + 1}`,
      email: `lead${i + 1}@loadtest.example`,
      phone: `+8801711${String(100000 + i)}`,
      deal_value: ((i * 37) % 50 + 1) * 10000,
      source: ["Referral", "LinkedIn", "Website", "Event", "Cold email"][i % 5],
      tags: [["hot"], ["fintech"], ["follow-up", "q1"], [], ["enterprise"]][i % 5],
      owner_id: owner!.id,
      next_step: i % 3 ? `Next step for lead ${i + 1}` : null,
      next_follow_up: i % 4 === 0 ? day((i % 21) - 10) : null,
      lost_reason: st.kind === "lost" ? ["Price too high", "Chose a competitor", "No budget", "No response"][i % 4] : null,
      custom: { industry: industries[i % 5] },
      board_position: i,
    };
  });
  for (let i = 0; i < rows.length; i += 250) {
    const { error } = await db.from("leads").insert(rows.slice(i, i + 250));
    if (error) throw error;
  }
  const { count } = await db.from("leads").select("id", { count: "exact", head: true }).eq("project_id", project.id);
  console.log(`${NAMES[1]}: ${project.id} (${count} leads)`);
}
