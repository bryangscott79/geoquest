import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CONTRAST_PAIRS, contrast, darkRoles, lightRoles, buildTokensCss } from "../src/tokens";

const here = path.dirname(fileURLToPath(import.meta.url));

describe.each([
  ["light", lightRoles],
  ["dark", darkRoles],
])("WCAG 2.2 AA contrast — %s theme", (_name, roles) => {
  it.each(CONTRAST_PAIRS)("$label ($fg on $bg) ≥ $min:1", ({ fg, bg, min }) => {
    const ratio = contrast(roles[fg]!, roles[bg]!);
    expect(ratio, `${fg} ${roles[fg]} on ${bg} ${roles[bg]} = ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(min);
  });
});

describe("tokens.css", () => {
  it("is in sync with src/tokens.ts (run `pnpm --filter @gw/ui tokens`)", () => {
    expect(readFileSync(path.join(here, "../tokens.css"), "utf8")).toBe(buildTokensCss());
  });
  it("dark theme defines every role the light theme does", () => {
    expect(Object.keys(darkRoles).sort()).toEqual(Object.keys(lightRoles).sort());
  });
});
