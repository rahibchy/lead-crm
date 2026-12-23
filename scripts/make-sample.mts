// Builds samples/sample-leads.xlsx (20 made-up rows) for trying the importer.
// Follow-up dates start from the day this runs, so run `npm run sample:xlsx` again if they look old.
// On purpose, "Proposal" isn't a stage and one Lost row has no reason: both show the importer's warnings.
import * as XLSX from "xlsx";
import { writeFileSync } from "node:fs";

// company, contact, industry, amount, status, follow-up (days from today), source, lost reason
type Row = [string, string, string, number, string, number | null, string, string?];
const leads: Row[] = [
  ["Korobilata Crafts", "Anika Rahman", "Retail", 85000, "Outreach", 1, "LinkedIn"],
  ["Kagojnouka Paper", "Shafiqul Islam", "Manufacturing", 240000, "Demo", 2, "Referral"],
  ["Dhanshalik Agro", "Rumana Akter", "Food", 310000, "Negotiation", 3, "Event"],
  ["Bonkoroi Furniture", "Habibur Rahman", "Manufacturing", 275000, "Proposal", 4, "Website"],
  ["Chapatabari Tea", "Nasrin Sultana", "Food", 190000, "Onboarded", 14, "Referral"],
  ["Moyurshuta Textiles", "Ashraful Alam", "Manufacturing", 460000, "Negotiation", 5, "LinkedIn"],
  ["Batashakunja Bakery", "Tahmina Begum", "Food", 70000, "Outreach", 6, "Website"],
  ["Doyelchaka Cycles", "Rakib Hasan", "Retail", 130000, "Lost", null, "Cold email", "Price too high"],
  ["Bornomichil Academy", "Sharmin Jahan", "Education", 110000, "Demo", 7, "Event"],
  ["Shusthobari Clinics", "Dr. Mahbub Alam", "Healthcare", 380000, "Demo", 3, "Referral"],
  ["Khamarbela Feeds", "Jasim Uddin", "Manufacturing", 295000, "Outreach", 8, "Cold email"],
  ["Hishabnodi Payments", "Tasnim Haque", "Fintech", 520000, "Negotiation", 2, "LinkedIn"],
  ["Jamrulbag Superstores", "Monir Hossain", "Retail", 340000, "Onboarded", 21, "Event"],
  ["Ilishbondor Cold Storage", "Parveen Akter", "Logistics", 410000, "Proposal", 9, "Referral"],
  ["Patajhora Packaging", "Zahid Hasan", "Manufacturing", 225000, "Outreach", 10, "Website"],
  ["Meghdakia Couriers", "Sumaiya Islam", "Logistics", 165000, "Demo", 5, "LinkedIn"],
  ["Akashnouka Cargo", "Delwar Hossain", "Logistics", 280000, "Lost", null, "Event"],
  ["Golabhora Rice Mills", "Ayesha Siddika", "Food", 355000, "Negotiation", 6, "Referral"],
  ["Shikkhajhuli Coaching", "Mehedi Hasan", "Education", 90000, "Outreach", 12, "Cold email"],
  ["Shefalijhor Pharmacy", "Rokeya Khatun", "Healthcare", 145000, "Onboarded", 30, "Website"],
];

const now = new Date();
const rows = leads.map(([company, contact, industry, amount, status, inDays, source, lostReason], i) => ({
  "Company": company,
  "Contact Person": contact,
  "E-mail": `${contact.replace(/^Dr\. /, "").split(" ")[0].toLowerCase()}@${company.toLowerCase().replace(/[^a-z]/g, "")}.example`,
  "Mobile": `+8801000000${101 + i}`, // +880 10 was listed as unassigned in December 2026
  "Amount (BDT)": amount,
  "Status": status,
  "Industry": industry,
  "Follow up": inDays === null ? null : new Date(now.getFullYear(), now.getMonth(), now.getDate() + inDays),
  "Lead Source": source,
  "Lost Reason": lostReason ?? null,
}));
const ws = XLSX.utils.json_to_sheet(rows, { cellDates: true });
ws["!cols"] = [26, 18, 38, 16, 14, 13, 15, 12, 13, 16].map((wch) => ({ wch }));
const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, ws, "Leads");
writeFileSync("samples/sample-leads.xlsx", XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
console.log("samples/sample-leads.xlsx written");
