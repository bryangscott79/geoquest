import type { Draft, DraftInput } from "./interface";

/** Deterministic email templates — used in LLM_MODE=off and mock. */

const money = (n?: number | null) => (n != null ? `$${Math.round(n).toLocaleString("en-US")}` : "");
const first = (name?: string | null) => (name ? name.split(/\s+/)[0] : "there");

const QUOTE_OPENERS = [
  (i: DraftInput) => `I wanted to check in on the quote we sent for ${i.projectName}${i.quoteNumber ? ` (${i.quoteNumber})` : ""}.`,
  (i: DraftInput) => `Following up on our ${i.productType ? i.productType.replace(/_/g, " ") + " " : ""}quote for ${i.projectName} — have you had a chance to review it?`,
  (i: DraftInput) => `Circling back on ${i.projectName}. I know bid timelines move quickly, so I wanted to make sure our numbers are in front of you.`,
];

export function templateDraft(i: DraftInput): Draft {
  const v = i.variant ?? 0;
  if (i.kind === "quote_followup") {
    const opener = QUOTE_OPENERS[v % QUOTE_OPENERS.length]!(i);
    const second = (i.touch ?? 1) >= 2;
    return {
      subject: second ? `Re: ${i.projectName} — still on your radar?` : `${i.projectName} — quote follow-up`,
      body: [
        `Hi ${first(i.recipientName)},`,
        "",
        opener,
        i.amountUsd ? `As a reminder, the quote came in at ${money(i.amountUsd)}.` : "",
        second
          ? "If the project has moved in a different direction, a quick note would help us plan. If it's still live, I'm happy to walk through the system, the hydraulic data or a value-engineering comparison against ACB or riprap."
          : "Happy to answer any questions on installation, lead times or the hydraulic performance data. If it would help, our engineer can also review the cross sections with you.",
        "",
        "Thanks,",
        i.repName,
        i.repTitle ?? "GeoQuest Geosynthetics",
      ]
        .filter((l) => l !== "")
        .join("\n")
        .replace(/,\n(?=[A-Z])/, ",\n\n"),
    };
  }
  if (i.kind === "pre_bid") {
    return {
      subject: `${i.projectName} — bid support`,
      body: `Hi ${first(i.recipientName)},\n\nWe noticed ${i.projectName}${i.location ? ` in ${i.location}` : ""} is coming up for bid. GeoQuest can provide pricing, submittal data and installation support for the erosion and scour protection scope.\n\nWould a quick call this week be useful?\n\nThanks,\n${i.repName}`,
    };
  }
  return {
    subject: `Waiting on you: ${i.projectName}`,
    body: `${i.summary}\n\nOpen the project in Groundwork to take the next step.`,
  };
}
