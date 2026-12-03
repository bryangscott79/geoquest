/**
 * Outlook-safe email templates: table layout, inline styles, token values inlined.
 * Token values mirror packages/ui/tokens.css (GeoQuest brand).
 */

export const T = {
  navy: "#031247",
  blue: "#004489",
  blue50: "#EDF3F9",
  red: "#E20025",
  text: "#1C1F24",
  muted: "#626873",
  border: "#DCDEE0",
  bg: "#F5F5F3",
  surface: "#FFFFFF",
  success: "#1E7A46",
  warning: "#9A6200",
  font: "Arial, Helvetica, sans-serif",
  mono: "Consolas, 'Courier New', monospace",
};

export const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function layout(opts: { title: string; preheader?: string; body: string; footer?: string }) {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(opts.title)}</title></head>
<body style="margin:0;padding:0;background:${T.bg};">
<span style="display:none;max-height:0;overflow:hidden;">${esc(opts.preheader ?? "")}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${T.bg};">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="640" cellpadding="0" cellspacing="0" border="0" style="width:640px;max-width:100%;background:${T.surface};border:1px solid ${T.border};">
<tr><td style="background:${T.navy};padding:16px 24px;font-family:${T.font};color:#FFFFFF;font-size:13px;letter-spacing:0.06em;">
<b style="font-size:15px;letter-spacing:0.08em;">GEOQUEST</b> &nbsp;<span style="color:#B9C3DA;">Groundwork</span></td></tr>
<tr><td style="height:3px;background:${T.red};line-height:3px;font-size:0;">&nbsp;</td></tr>
<tr><td style="padding:24px;font-family:${T.font};color:${T.text};font-size:14px;line-height:1.5;">${opts.body}</td></tr>
<tr><td style="padding:16px 24px;border-top:1px solid ${T.border};font-family:${T.font};color:${T.muted};font-size:12px;">${opts.footer ?? "Sent by Groundwork for GeoQuest Geosynthetics."}</td></tr>
</table></td></tr></table></body></html>`;
}

export interface DigestItem {
  id: string;
  name: string;
  location: string;
  bidDate: string | null;
  daysToBid: number | null;
  specStatus: string;
  sqFt: number | null;
  valueUsd: number | null;
  engineer: string | null;
  score: number | null;
  why: string;
  url: string;
  tier: string;
}

const SPEC_LABEL: Record<string, string> = {
  direct_ours: "Direct spec (ours)",
  direct_competitor: "Competitor spec",
  value_engineer: "Value-engineer",
  unknown: "Unknown",
};

export function digestHtml(opts: { recipientName: string; date: string; items: DigestItem[]; appUrl: string }) {
  const n = opts.items.length;
  const rows = opts.items
    .map(
      (i) => `<tr><td style="padding:14px 0;border-bottom:1px solid ${T.border};font-family:${T.font};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td valign="top" style="font-family:${T.font};">
<a href="${esc(i.url)}" style="color:${T.blue};font-size:15px;font-weight:bold;text-decoration:none;">${esc(i.name)}</a>
<div style="color:${T.muted};font-size:12px;margin-top:2px;">${esc(i.location)} &middot; Bid ${esc(i.bidDate ?? "TBD")}${i.daysToBid != null && i.daysToBid <= 7 ? ` <b style="color:${T.red};">&#9679; ${i.daysToBid}d</b>` : i.daysToBid != null ? ` (${i.daysToBid}d)` : ""}</div>
<div style="font-size:13px;margin-top:6px;">${esc(SPEC_LABEL[i.specStatus] ?? i.specStatus)} &middot; <span style="font-family:${T.mono};">${i.sqFt != null ? i.sqFt.toLocaleString("en-US") + " sq ft" : "sq ft TBD"}</span> &middot; <span style="font-family:${T.mono};">${i.valueUsd != null ? "$" + Math.round(i.valueUsd).toLocaleString("en-US") : "value TBD"}</span>${i.tier === "mega" ? ` &middot; <b style="color:${T.navy};">MEGA</b>` : ""}</div>
<div style="font-size:12px;color:${T.muted};margin-top:4px;">EOR: ${esc(i.engineer ?? "unknown")} &middot; Why: ${esc(i.why)}</div>
</td>
<td valign="top" width="56" align="right" style="font-family:${T.mono};font-size:20px;color:${T.navy};font-weight:bold;">${i.score ?? "–"}</td>
</tr></table></td></tr>`,
    )
    .join("");
  const body = `<p style="margin:0 0 4px;font-size:12px;color:${T.muted};text-transform:uppercase;letter-spacing:0.06em;">Opportunity Radar &middot; ${esc(opts.date)}</p>
<h1 style="margin:0 0 16px;font-size:22px;color:${T.navy};font-family:${T.font};">${n} new qualified ${n === 1 ? "opportunity" : "opportunities"}</h1>
<p style="margin:0 0 8px;">Good morning ${esc(opts.recipientName.split(" ")[0])} — here's what the radar picked up since yesterday.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows || `<tr><td style="padding:16px 0;color:${T.muted};font-family:${T.font};">Nothing new today. The radar is still watching.</td></tr>`}</table>
<p style="margin:20px 0 0;"><a href="${esc(opts.appUrl)}/radar" style="background:${T.blue};color:#FFFFFF;padding:10px 16px;text-decoration:none;font-weight:bold;font-size:13px;display:inline-block;">Open the Radar</a></p>`;
  return layout({ title: `${n} new qualified opportunities`, preheader: opts.items.map((i) => i.name).slice(0, 3).join(" · "), body });
}

export function followupHtml(bodyText: string) {
  // Customer-facing follow-ups go out as plain, personal-looking mail (no marketing chrome).
  return `<div style="font-family:${T.font};font-size:14px;line-height:1.5;color:${T.text};">${esc(bodyText).replace(/\n/g, "<br>")}</div>`;
}

export function nudgeHtml(opts: { title: string; text: string; url: string }) {
  return layout({
    title: opts.title,
    body: `<h1 style="margin:0 0 12px;font-size:18px;color:${T.navy};">${esc(opts.title)}</h1><p style="margin:0 0 16px;">${esc(opts.text)}</p><a href="${esc(opts.url)}" style="background:${T.blue};color:#FFFFFF;padding:10px 16px;text-decoration:none;font-weight:bold;font-size:13px;display:inline-block;">Open in Groundwork</a>`,
  });
}
