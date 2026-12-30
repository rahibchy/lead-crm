// Demo data: one project ("Demo project") with 20 made-up leads across all stages, each with a dated history.
//   npm run seed          -> add it (skips if a demo project already exists)
//   npm run seed:remove   -> delete every demo project and its leads/history
//
// Companies and people are invented. Emails end in .example, and phone numbers start with +880 10, a prefix
// listed as unassigned in December 2026, so that nothing here should reach a real person.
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

const { data: existing, error: eErr } = await admin.from("projects").select("id").eq("is_demo", true).limit(1);
if (eErr) throw eErr;
if (existing?.length) {
  console.log("A demo project already exists. Run `npm run seed:remove` first to recreate it.");
  process.exit(0);
}

// Owner for the sample leads: the first active admin (you).
const { data: owner, error: oErr } = await admin
  .from("profiles")
  .select("id, full_name, email")
  .eq("role", "admin")
  .eq("active", true)
  .order("created_at")
  .limit(1)
  .maybeSingle();
if (oErr) throw oErr;
if (!owner) throw new Error("Create your admin login first (docs/OPERATIONS.md, section 2).");

// Dates are relative to the day this runs and count working days (Sunday to Thursday), in Dhaka (UTC+6).
// workday(-2) = two working days ago, workday(0) = today.
const workday = (offset: number) => {
  const d = new Date(Date.now() + 6 * 3600 * 1000);
  const step = Math.sign(offset);
  for (let left = Math.abs(offset); left > 0; ) {
    d.setUTCDate(d.getUTCDate() + step);
    if (d.getUTCDay() !== 5 && d.getUTCDay() !== 6) left--;
  }
  return d.toISOString().slice(0, 10);
};
const at = (daysAgo: number, time: string) => `${workday(-daysAgo)}T${time}:00+06:00`;

type StageName = "Outreach" | "Demo" | "Negotiation" | "Onboarded" | "Lost";
// What happened to a lead: [working days ago (1 or more), Dhaka time, what]. Oldest first; the first entry creates it.
type Change = { created: true } | { note: string } | { move: StageName; reason?: string } | { edit: Record<string, unknown> };
type Event = [daysAgo: number, time: string, change: Change];
type DemoLead = {
  company: string;
  contact: string;
  industry: string;
  value: number; // as first entered; an "edit" can change it later
  source: "Referral" | "LinkedIn" | "Website" | "Event" | "Cold email";
  tags: string[]; // from: priority, multi-branch, pilot, integration
  background?: string;
  nextStep?: string;
  followUp?: number; // working days from today
  history: Event[];
};

const INDUSTRIES = ["Education", "Fintech", "Food", "Healthcare", "Logistics", "Manufacturing", "Retail"];
const created: Change = { created: true };

// The story: the team sells order and stock software to mid-sized companies.
const leads: DemoLead[] = [
  // Outreach
  {
    company: "Shimulkatha Foods", contact: "Farhana Akter", industry: "Food", value: 180000, source: "Referral", tags: ["priority"],
    nextStep: "Intro call with the operations head", followUp: 0,
    history: [
      [4, "10:20", created],
      [2, "15:05", { note: "Referred by a current customer. They take distributor orders by phone and lose track of changes. Asked us to call after lunch." }],
    ],
  },
  {
    company: "Borshapath Couriers", contact: "Rafiq Hasan", industry: "Logistics", value: 260000, source: "LinkedIn", tags: ["multi-branch"],
    nextStep: "Send the two-page overview", followUp: -2,
    history: [
      [9, "11:40", created],
      [5, "16:15", { note: "Replied on LinkedIn. Eleven hubs, each with its own spreadsheet. Wants something short to forward to the owner." }],
    ],
  },
  {
    company: "Jonakdeep Electricals", contact: "Sabbir Rahman", industry: "Retail", value: 140000, source: "Website", tags: [],
    nextStep: "Call back to set a demo time", followUp: 1,
    history: [
      [3, "12:10", created],
      [1, "11:30", { note: "Filled in the website form. Two showrooms and one warehouse. Busy with a stock count, so asked us to call back." }],
    ],
  },
  {
    company: "Kolmikantha Publishing", contact: "Mahmuda Khatun", industry: "Education", value: 95000, source: "Cold email", tags: [],
    nextStep: "Second email with a sample stock report", followUp: 3,
    history: [
      [6, "09:50", created],
      [6, "09:55", { note: "First email sent. She opened it and asked whether we handle returns from bookshops. We do." }],
    ],
  },
  {
    company: "Shobujthaal Catering", contact: "Naimul Karim", industry: "Food", value: 120000, source: "Event", tags: [],
    nextStep: "Ask for a list of their menu items", followUp: 4,
    history: [
      [5, "14:30", created],
      [4, "10:45", { note: "Met at a trade fair stand. Caters for offices, about 40 orders a day. Interested in the kitchen stock list only." }],
    ],
  },
  // Demo
  {
    company: "Nirogpath Clinics", contact: "Dr. Nusrat Jahan", industry: "Healthcare", value: 420000, source: "Website", tags: ["multi-branch", "priority"],
    nextStep: "Demo with the purchase team", followUp: 0,
    history: [
      [14, "10:05", created],
      [11, "12:20", { note: "Six clinics order medicine separately and often run short. She wants one view of stock with expiry dates." }],
      [7, "15:40", { move: "Demo" }],
      [3, "11:10", { note: "Demo time agreed. Four people will join, including accounts. Prepare the expiry-date screen." }],
    ],
  },
  {
    company: "Nilkhaam Lending", contact: "Imran Hossain", industry: "Fintech", value: 350000, source: "Event", tags: ["integration"],
    nextStep: "Answer their API questions", followUp: -1,
    history: [
      [17, "11:15", created],
      [12, "14:00", { move: "Demo" }],
      [6, "16:30", { note: "Demo done. They lend against shop inventory and want to read stock levels through our API. Sent us five technical questions." }],
    ],
  },
  {
    company: "Jhinukmala Stores", contact: "Sadia Islam", industry: "Retail", value: 280000, source: "Referral", tags: ["multi-branch"],
    nextStep: "Second demo at the Mirpur branch", followUp: 1,
    history: [
      [15, "10:30", created],
      [10, "13:10", { move: "Demo" }],
      [4, "12:45", { note: "First demo went well with the owner. Branch managers were not in the room, so we repeat it for them on site." }],
    ],
  },
  {
    company: "Dudhsanko Dairy", contact: "Tanvir Ahmed", industry: "Food", value: 310000, source: "LinkedIn", tags: ["pilot"],
    nextStep: "Agree the scope of a one-depot pilot", followUp: 2,
    history: [
      [19, "09:40", created],
      [13, "11:00", { move: "Demo" }],
      [5, "15:20", { note: "Likes the daily route sheet. Worried that drivers will not use a phone app, so proposed a pilot at one depot first." }],
    ],
  },
  // Negotiation
  {
    company: "Kathmoyuri Furniture", contact: "Shahana Begum", industry: "Manufacturing", value: 540000, source: "Referral", tags: ["multi-branch", "priority"],
    background: "One factory and four showrooms. Shahana runs operations; the managing director signs contracts.",
    nextStep: "Call to confirm the contract start date", followUp: 0,
    history: [
      [27, "10:10", created],
      [25, "12:30", { note: "Showrooms sell pieces the factory has already promised to someone else. They want live stock before the next sales season." }],
      [21, "11:20", { move: "Demo" }],
      [16, "16:00", { note: "Demo at the factory with six people. The reservation screen solved their main problem. Asked for a price for five sites." }],
      [15, "10:40", { move: "Negotiation" }],
      [8, "14:25", { note: "Quote is over their limit. They will drop the accounting link for now and take it up next year." }],
      [7, "11:05", { edit: { deal_value: 480000 } }],
      [2, "15:50", { note: "Revised quote accepted in principle. The managing director is reading the contract and wants a fixed start date." }],
    ],
  },
  {
    company: "Shutokabbo Home Textiles", contact: "Mizanur Rahman", industry: "Manufacturing", value: 390000, source: "LinkedIn", tags: ["integration"],
    nextStep: "Send the revised quote", followUp: -1,
    history: [
      [24, "09:30", created],
      [18, "12:00", { move: "Demo" }],
      [11, "15:15", { move: "Negotiation" }],
      [3, "13:35", { note: "Wants to pay in two halves and add barcode labels. Finance is fine with it. Quote needs both changes." }],
    ],
  },
  {
    company: "Rongpakhal Paints", contact: "Lubna Yasmin", industry: "Manufacturing", value: 620000, source: "Event", tags: ["priority"],
    nextStep: "Contract review with their lawyer", followUp: 2,
    history: [
      [30, "11:50", created],
      [23, "10:15", { move: "Demo" }],
      [12, "14:40", { move: "Negotiation" }],
      [4, "16:10", { note: "Price agreed. Their lawyer asked for a clause on getting their data back if they leave. We can offer a full export." }],
    ],
  },
  // Onboarded (won)
  {
    company: "Tantuchhaya Knitwear", contact: "Kamrul Alam", industry: "Manufacturing", value: 560000, source: "Referral", tags: ["integration"],
    nextStep: "First-month check-in", followUp: 5,
    history: [
      [48, "10:00", created],
      [41, "11:30", { move: "Demo" }],
      [33, "15:00", { move: "Negotiation" }],
      [18, "12:15", { move: "Onboarded" }],
      [14, "16:20", { note: "Training done for 14 people. Yarn stock imported from their old sheets with no missing items." }],
    ],
  },
  {
    company: "Mrittikalok Ceramics", contact: "Nadia Sultana", industry: "Manufacturing", value: 330000, source: "Website", tags: [],
    history: [
      [52, "09:45", created],
      [44, "14:10", { move: "Demo" }],
      [37, "10:50", { move: "Negotiation" }],
      [26, "13:00", { move: "Onboarded" }],
      [22, "11:25", { note: "Live at the factory. First invoice paid. Breakage report is the screen they use most." }],
    ],
  },
  {
    company: "Haldijhor Pharmacy", contact: "Arif Hossain", industry: "Healthcare", value: 210000, source: "Cold email", tags: ["pilot", "multi-branch"],
    nextStep: "Review the pilot and quote for three more shops", followUp: 9,
    history: [
      [39, "12:40", created],
      [32, "10:20", { move: "Demo" }],
      [25, "15:30", { move: "Negotiation" }],
      [13, "11:45", { move: "Onboarded" }],
      [9, "14:05", { note: "Pilot shop is running. Staff scan every sale. Owner wants to see one full month before adding the other shops." }],
    ],
  },
  {
    company: "Pathshiri Learning", contact: "Rezaul Haque", industry: "Education", value: 150000, source: "Referral", tags: [],
    history: [
      [36, "10:35", created],
      [29, "12:50", { move: "Demo" }],
      [20, "11:10", { move: "Onboarded" }],
      [19, "15:45", { note: "Decided soon after the demo and skipped the quote round. Uses it for course kits sent to students." }],
    ],
  },
  // Lost
  {
    company: "Nodibaank Freight", contact: "Moushumi Das", industry: "Logistics", value: 450000, source: "LinkedIn", tags: ["integration"],
    history: [
      [43, "11:00", created],
      [35, "14:20", { move: "Demo" }],
      [28, "10:30", { move: "Negotiation" }],
      [17, "16:40", { move: "Lost", reason: "Chose a competitor" }],
      [17, "16:45", { note: "They needed customs paperwork built in, which we do not have. Parted on good terms." }],
    ],
  },
  {
    company: "Panshimela Seafoods", contact: "Jahid Hasan", industry: "Food", value: 300000, source: "Event", tags: [],
    nextStep: "Call again once their new budget opens", followUp: 45,
    history: [
      [38, "09:55", created],
      [31, "13:25", { move: "Demo" }],
      [16, "12:05", { move: "Lost", reason: "No budget" }],
      [16, "12:15", { note: "Good fit, but a new freezer took this year's money. Jahid asked us to call again in a couple of months." }],
    ],
  },
  {
    company: "Chakaghuri Auto Parts", contact: "Selina Parvin", industry: "Retail", value: 160000, source: "Cold email", tags: [],
    history: [
      [34, "10:45", created],
      [27, "15:10", { move: "Demo" }],
      [21, "11:35", { move: "Negotiation" }],
      [10, "14:50", { move: "Lost", reason: "Price too high" }],
      [10, "14:55", { note: "Wanted a one-time payment and no yearly fee. One small shop, so the yearly plan was hard to justify." }],
    ],
  },
  {
    company: "Thikanapath Movers", contact: "Faisal Kabir", industry: "Logistics", value: 130000, source: "Website", tags: [],
    history: [
      [22, "12:25", created],
      [15, "10:55", { move: "Demo" }],
      [8, "13:40", { move: "Lost", reason: "Price too high" }],
      [8, "13:45", { note: "Only needs a booking calendar, not stock control. Staying with a shared calendar for now." }],
    ],
  },
];

const { data: project, error: pErr } = await admin.from("projects").insert({ name: "Demo project", is_demo: true }).select().single();
if (pErr) throw pErr;
const { error: fErr } = await admin.from("custom_fields").insert({
  project_id: project.id,
  key: "industry",
  label: "Industry",
  type: "dropdown",
  options: INDUSTRIES,
  position: 0,
});
if (fErr) throw fErr;
const { data: stages, error: sErr } = await admin.from("stages").select("id, name").eq("project_id", project.id);
if (sErr) throw sErr;
const stageId = (name: StageName) => stages.find((s) => s.name === name)!.id;

// Each lead is added to Outreach and then moved, edited and noted step by step, so the database's own
// triggers write the history. They stamp every entry "now" and "System", so each step's entries are
// then given the demo date and the owner's name.
async function addLead(l: DemoLead, i: number) {
  const followUp = l.followUp === undefined ? null : workday(l.followUp);
  const endsLost = l.history.some(([, , change]) => "move" in change && change.move === "Lost");
  const { data: lead, error } = await admin
    .from("leads")
    .insert({
      project_id: project.id,
      stage_id: stageId("Outreach"),
      company_name: l.company,
      contact_name: l.contact,
      email: `${l.contact.replace(/^Dr\. /, "").split(" ")[0].toLowerCase()}@${l.company.toLowerCase().replace(/[^a-z]/g, "")}.example`,
      phone: `+8801000000${String(i + 1).padStart(3, "0")}`,
      deal_value: l.value,
      source: l.source,
      tags: l.tags,
      owner_id: owner!.id,
      notes: l.background ?? null,
      next_step: l.nextStep ?? null,
      next_follow_up: endsLost ? null : followUp, // moving to Lost clears it, so it is set in that step
      custom: { industry: l.industry },
      board_position: i,
    })
    .select("id, created_at")
    .single();
  if (error) throw error;

  let stageChangedAt = "";
  for (const [daysAgo, time, change] of l.history) {
    const when = at(daysAgo, time);
    if ("note" in change) {
      const { error: nErr } = await admin.from("activities").insert({ lead_id: lead.id, project_id: project.id, type: "note", body: change.note });
      if (nErr) throw nErr;
    } else if ("move" in change || "edit" in change) {
      const patch =
        "move" in change
          ? { stage_id: stageId(change.move), lost_reason: change.reason ?? null, ...(change.move === "Lost" ? { next_follow_up: followUp } : {}) }
          : change.edit;
      const { error: uErr } = await admin.from("leads").update(patch).eq("id", lead.id);
      if (uErr) throw uErr;
    }
    if (!("note" in change) && !("edit" in change)) stageChangedAt = when;
    // Entries from earlier steps already have a past date, so this only touches the ones just written.
    const { error: dErr } = await admin
      .from("activities")
      .update({ created_at: when, actor_id: owner!.id, actor_name: owner!.full_name || owner!.email })
      .eq("lead_id", lead.id)
      .gte("created_at", lead.created_at);
    if (dErr) throw dErr;
  }

  const { error: tErr } = await admin
    .from("leads")
    .update({ created_at: at(l.history[0][0], l.history[0][1]), stage_changed_at: stageChangedAt })
    .eq("id", lead.id);
  if (tErr) throw tErr;
}

try {
  await Promise.all(leads.map(addLead));
} catch (e) {
  console.error("Seeding stopped part-way. Run `npm run seed:remove`, then try again.");
  throw e;
}

console.log(`Created "Demo project" with ${leads.length} sample leads (owner: ${owner.full_name || "admin"}).`);
console.log("Remove it any time with: npm run seed:remove");
