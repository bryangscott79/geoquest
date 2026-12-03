import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import {
  DraftSchema,
  LlmRefusalError,
  PlanExtractionSchema,
  PROMPT_VERSIONS,
  type DraftInput,
  type ExtractInput,
  type LLMProvider,
} from "./interface";

/**
 * Live LLM provider (Anthropic API).
 * - Only the top-N keyword-dense pages are sent, never the whole plan set.
 * - Output is constrained with structured outputs and validated with Zod.
 * - Server-side fallback ("default") is enabled so a policy decline on the
 *   primary model is retried server-side instead of failing the scan.
 * - The caller logs model + prompt version for every call (llm_calls table).
 */

const EXTRACT_SYSTEM = `You extract facts from civil-engineering bid documents (plans and specifications) for GeoQuest Geosynthetics, which supplies cast-in-place fabric-formed concrete erosion and scour protection (concrete mattresses) and geosynthetic reinforcement. Its competitors are articulated concrete block (ACB / cable concrete) and riprap.

Return only facts supported by the supplied pages. Each page is wrapped in <page n="...">. Cite every fact in "evidence" with the page number and a short verbatim quote.

Field rules:
- product_types: erosion/scour products the documents call for or allow.
- spec_status: "direct_ours" if fabric-formed concrete / concrete mattress is the specified product; "direct_competitor" if ACB, cable concrete or riprap is the specified product; "value_engineer" if alternates or "approved equal" are allowed or the scope fits but no product is fixed; otherwise "unknown".
- est_sq_ft: total area of the armoring scope in square feet. Convert square yards (SY × 9). Null if not stated. Explain the derivation with page refs in sq_ft_basis.
- bid_date: ISO date (YYYY-MM-DD) bids are due, or null.
- engineer_of_record: the design firm and engineer; empty strings when absent. Never invent contact details.
- confidence: 0–1, your overall confidence in the extraction.`;

const DRAFT_SYSTEM = `You draft short, plain business emails for a GeoQuest Geosynthetics sales rep. Write in the rep's voice: friendly, direct, specific to the project, no hype, no emojis, under 140 words. Never invent prices, dates or commitments that are not in the facts given. Sign with the rep's name. A human reviews every draft before it is sent.`;

export function createLiveLlm(opts: { apiKey?: string; model?: string } = {}): LLMProvider {
  const client = new Anthropic(opts.apiKey ? { apiKey: opts.apiKey } : {});
  const model = opts.model ?? process.env.LLM_MODEL ?? "claude-opus-5-5";

  return {
    mode: "live",
    async extractPlan(input: ExtractInput) {
      const pagesText = input.pages.map((p) => `<page n="${p.page}">\n${p.text}\n</page>`).join("\n");
      const res = await client.beta.messages.parse({
        model,
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        thinking: { type: "adaptive" },
        output_config: { effort: "medium", format: betaZodOutputFormat(PlanExtractionSchema) },
        system: EXTRACT_SYSTEM,
        messages: [
          {
            role: "user",
            content: `Project: ${input.projectName}\n\nThese are the most keyword-dense pages from the plan set:\n\n${pagesText}`,
          },
        ],
      });
      if (res.stop_reason === "refusal") throw new LlmRefusalError(res.stop_details?.category ?? null);
      const output = PlanExtractionSchema.parse(res.parsed_output);
      return {
        output,
        meta: {
          model: res.model,
          promptVersion: PROMPT_VERSIONS.extract,
          mode: "live",
          inputChars: pagesText.length,
          inputTokens: res.usage.input_tokens,
          outputTokens: res.usage.output_tokens,
          stopReason: res.stop_reason,
        },
      };
    },

    async draft(input: DraftInput) {
      const facts = JSON.stringify(
        {
          kind: input.kind,
          rep: { name: input.repName, title: input.repTitle },
          recipient: { name: input.recipientName, org: input.recipientOrg },
          project: input.projectName,
          location: input.location,
          quote: { number: input.quoteNumber, amount_usd: input.amountUsd, days_without_reply: input.ageDays, touch: input.touch },
          product: input.productType,
          situation: input.summary,
          variant_hint: input.variant ? `Take a different angle than a standard check-in (variant ${input.variant}).` : undefined,
        },
        null,
        2,
      );
      const res = await client.beta.messages.parse({
        model,
        max_tokens: 4000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low", format: betaZodOutputFormat(DraftSchema) },
        system: DRAFT_SYSTEM,
        messages: [{ role: "user", content: `Draft the email from these facts:\n${facts}` }],
      });
      if (res.stop_reason === "refusal") throw new LlmRefusalError(res.stop_details?.category ?? null);
      const output = DraftSchema.parse(res.parsed_output);
      return {
        output,
        meta: {
          model: res.model,
          promptVersion: input.kind === "internal_nudge" ? PROMPT_VERSIONS.draftNudge : PROMPT_VERSIONS.draftFollowup,
          mode: "live",
          inputChars: facts.length,
          inputTokens: res.usage.input_tokens,
          outputTokens: res.usage.output_tokens,
          stopReason: res.stop_reason,
        },
      };
    },
  };
}
