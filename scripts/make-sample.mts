// Builds samples/sample-leads.xlsx (20 rows) for trying the importer.
import * as XLSX from "xlsx";
import { writeFileSync } from "node:fs";
const names = ["Amberline Crafts","Banyan Paper Co","Coral Card Services","Delta Sellers Hub","Ember Logistics","Fernleaf Foods","Granary Agro","Harborwood Furniture","Indigo Leaf Tea","Juniper Studio","Kestrel Farms Retail","Lotus Seed House","Marigold Bazar","Nimbus Pay","Orchid Interiors","Pebble Rides","Quill Labs","Riverstone Plastics","Saffron Stores","Teakwood Digital"];
const stages = ["Outreach","Demo","Negotiation","Onboarded","Lost","Proposal"]; // "Proposal" isn't a stage -> default
const industries = ["Retail","Fintech","Healthcare","Manufacturing","Education"];
const rows = names.map((n, i) => ({
  "Company": n,
  "Contact Person": `Contact ${i + 1}`,
  "E-mail": `contact${i + 1}@${n.toLowerCase().replace(/[^a-z]/g, "")}.example`,
  "Mobile": `+88017110${String(i).padStart(5, "0")}`,
  "Amount (BDT)": (i + 1) * 25000,
  "Status": stages[i % stages.length],
  "Industry": industries[i % industries.length],
  "Follow up": new Date(2026, 11, 1 + i),
  "Lead Source": i % 2 ? "Referral" : "LinkedIn",
}));
const ws = XLSX.utils.json_to_sheet(rows, { cellDates: true });
const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, ws, "Leads");
writeFileSync("samples/sample-leads.xlsx", XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
console.log("samples/sample-leads.xlsx written");
