import { followUpLabel, formatDate } from "./dates.ts";

export type DigestItem = {
  id: string;
  project_id: string;
  company_name: string;
  next_step: string | null;
  next_follow_up: string;
  stage: string;
  project: string;
};

// Design tokens (Operate): sage canvas, white card, forest ink, moss action, clay for overdue.
const C = {
  canvas: "#e0e0e0",
  card: "#ffffff",
  ink: "#09352e",
  slate: "#6c7a79",
  lichen: "#cad3d2",
  ash: "#f2f4f3",
  moss: "#85c093",
  fern: "#007010",
  fernTint: "#eef6f0",
  clay: "#a3402e",
  clayTint: "#f8eeeb",
};
const MAX_PER_SECTION = 15; // keep the email readable on busy days; the rest is one click away
const SANS = "Inter,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const MONO = "'IBM Plex Mono',Menlo,Consolas,'Courier New',monospace";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function label(text: string, color = C.slate) {
  return `<span style="font-family:${MONO};font-size:11px;font-weight:500;letter-spacing:2px;text-transform:uppercase;color:${color}">${esc(text)}</span>`;
}

function row(i: DigestItem, today: string, site: string) {
  const overdue = i.next_follow_up < today;
  const href = `${site}/p/${i.project_id}/leads/${i.id}`;
  const tag = overdue
    ? `<span style="display:inline-block;padding:2px 8px;border-radius:4px;background:${C.clayTint};color:${C.clay};font-family:${SANS};font-size:12px;font-weight:500;white-space:nowrap">${esc(followUpLabel(i.next_follow_up, today))}</span>`
    : `<span style="display:inline-block;padding:2px 8px;border-radius:4px;background:${C.fernTint};color:${C.fern};font-family:${SANS};font-size:12px;font-weight:500;white-space:nowrap">Today</span>`;
  return `<tr><td style="padding:14px 0;border-top:1px solid ${C.lichen}">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
      <td style="vertical-align:top">
        <a href="${href}" style="font-family:${SANS};font-size:15px;font-weight:600;color:${C.ink};text-decoration:none">${esc(i.company_name)}</a>
        <div style="font-family:${SANS};font-size:13px;line-height:20px;color:${C.slate};padding-top:2px">${esc(i.project)} &nbsp;·&nbsp; ${esc(i.stage)}</div>
        ${i.next_step ? `<div style="font-family:${SANS};font-size:14px;line-height:20px;color:${C.ink};padding-top:4px">&rarr; ${esc(i.next_step)}</div>` : ""}
      </td>
      <td style="vertical-align:top;text-align:right;padding-left:12px;width:1%">${tag}</td>
    </tr></table>
  </td></tr>`;
}

function section(title: string, list: DigestItem[], color: string, today: string, site: string) {
  if (!list.length) return "";
  const shown = list.slice(0, MAX_PER_SECTION);
  const more = list.length - shown.length;
  return `<tr><td style="padding:28px 32px 0">
    ${label(`${title} · ${list.length}`, color)}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-top:10px">
      ${shown.map((i) => row(i, today, site)).join("")}
      ${more ? `<tr><td style="padding:12px 0 0;border-top:1px solid ${C.lichen};font-family:${SANS};font-size:14px"><a href="${site}" style="color:${C.fern};text-decoration:none;font-weight:500">and ${more} more in Trellis &rarr;</a></td></tr>` : ""}
    </table>
  </td></tr>`;
}

/** The daily digest email: HTML (works in Gmail, Outlook, Apple Mail, phones) + plain text. */
export function renderDigest(name: string, items: DigestItem[], today: string, site: string) {
  const overdue = items.filter((i) => i.next_follow_up < today).sort((a, b) => a.next_follow_up.localeCompare(b.next_follow_up));
  const dueToday = items.filter((i) => i.next_follow_up === today);
  const first = name.split(/[\s@]/)[0] || "there";
  const count = `${items.length} follow-up${items.length === 1 ? "" : "s"}`;
  const n = dueToday.length;
  const subject = !n
    ? `${count} overdue`
    : `${n} follow-up${n === 1 ? "" : "s"} due today${overdue.length ? ` · ${overdue.length} overdue` : ""}`;
  const preheader = overdue.length
    ? `${overdue.length} overdue, ${dueToday.length} due today. First up: ${overdue[0].company_name}.`
    : `${dueToday.length} due today. First up: ${dueToday[0]?.company_name ?? ""}.`;

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:${C.canvas};font-family:${SANS}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.canvas}">
<tr><td align="center" style="padding:28px 12px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px">
    <tr><td style="padding:0 4px 14px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
        <td style="vertical-align:middle"><a href="${site}" style="text-decoration:none">
          <img src="${site}/email-logo.png" width="28" height="28" alt="" style="display:inline-block;vertical-align:middle;border:0;border-radius:7px">
          <span style="font-family:${SANS};font-size:17px;font-weight:600;color:${C.ink};vertical-align:middle;padding-left:8px">Trellis</span>
        </a></td>
        <td style="vertical-align:middle;text-align:right">${label(formatDate(today))}</td>
      </tr></table>
    </td></tr>

    <tr><td style="background:${C.card};border:1px solid ${C.lichen};border-radius:12px;padding:0">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr><td style="padding:32px 32px 0">
          ${label("[ Daily digest ]")}
          <h1 style="margin:10px 0 6px;font-family:${SANS};font-size:24px;line-height:30px;font-weight:600;color:${C.ink}">Good morning, ${esc(first)}</h1>
          <p style="margin:0;font-family:${SANS};font-size:15px;line-height:23px;color:${C.slate}">You have <strong style="color:${C.ink}">${count}</strong> to take care of today.</p>
        </td></tr>

        <tr><td style="padding:20px 32px 0">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
            <td style="background:${C.clayTint};border-radius:8px;padding:10px 16px">
              <div style="font-family:${SANS};font-size:22px;font-weight:600;color:${C.clay};line-height:26px">${overdue.length}</div>
              ${label("Overdue", C.clay)}
            </td>
            <td style="width:10px"></td>
            <td style="background:${C.fernTint};border-radius:8px;padding:10px 16px">
              <div style="font-family:${SANS};font-size:22px;font-weight:600;color:${C.fern};line-height:26px">${dueToday.length}</div>
              ${label("Due today", C.fern)}
            </td>
          </tr></table>
        </td></tr>

        ${section("Overdue", overdue, C.clay, today, site)}
        ${section("Due today", dueToday, C.fern, today, site)}

        <tr><td style="padding:28px 32px 32px">
          <a href="${site}" style="display:inline-block;background:${C.moss};color:${C.ink};font-family:${SANS};font-size:14px;font-weight:600;text-decoration:none;padding:12px 22px;border-radius:12px">Open Trellis &rarr;</a>
        </td></tr>
      </table>
    </td></tr>

    <tr><td style="padding:16px 4px 0;font-family:${SANS};font-size:12px;line-height:18px;color:${C.slate}">
      Sent at 08:00 Dhaka time because these leads have a follow-up date today or earlier. To stop a reminder, change or clear the lead&rsquo;s follow-up date in Trellis.
    </td></tr>
  </table>
</td></tr>
</table>
</body></html>`;

  const line = (i: DigestItem) =>
    `- ${i.company_name} (${i.project}, ${i.stage}) ${followUpLabel(i.next_follow_up, today)}${i.next_step ? `\n  Next: ${i.next_step}` : ""}\n  ${site}/p/${i.project_id}/leads/${i.id}`;
  const listText = (list: DigestItem[]) =>
    list.slice(0, MAX_PER_SECTION).map(line).join("\n") +
    (list.length > MAX_PER_SECTION ? `\n...and ${list.length - MAX_PER_SECTION} more in Trellis` : "");
  const text = [
    `Good morning, ${first}`,
    `You have ${count} to take care of today (${formatDate(today)}).`,
    overdue.length ? `\nOVERDUE (${overdue.length})\n${listText(overdue)}` : "",
    dueToday.length ? `\nDUE TODAY (${dueToday.length})\n${listText(dueToday)}` : "",
    `\nOpen Trellis: ${site}`,
  ].join("\n");

  return { html, text, subject };
}
