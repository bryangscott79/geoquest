import { heuristicExtract } from "@gw/core";
import { PROMPT_VERSIONS, type LLMProvider } from "./interface";
import { templateDraft } from "./templates";

/**
 * mock: deterministic heuristics + templates, labelled as a mock model.
 * off:  identical behaviour, labelled "deterministic" — the app stays fully usable with no AI.
 */
export function createDeterministicLlm(mode: "mock" | "off"): LLMProvider {
  const model = mode === "mock" ? "mock-llm" : "deterministic";
  return {
    mode,
    async extractPlan(input) {
      const output = heuristicExtract(input.pages);
      const inputChars = input.pages.reduce((a, p) => a + p.text.length, 0);
      return { output, meta: { model, promptVersion: PROMPT_VERSIONS.extract, mode, inputChars } };
    },
    async draft(input) {
      const output = templateDraft(input);
      const pv = input.kind === "internal_nudge" ? PROMPT_VERSIONS.draftNudge : PROMPT_VERSIONS.draftFollowup;
      return { output, meta: { model, promptVersion: pv, mode, inputChars: input.summary.length } };
    },
  };
}
