import { describe, expect, it } from "vitest";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { heuristicExtract, scanPages, topPages, SEED_KEYWORDS } from "@gw/core";
import { PLAN_FIXTURES, FEED_FIXTURES, renderPlanPdf, parseCsv, rowsToOpportunities, parseAlertEmail, signPayload, verifySignature, templateDraft } from "../src";
import { createLocalDocIntel } from "../src/docintel/local";
import { createLocalFileStore } from "../src/filestore/local";
import { createDeterministicLlm } from "../src/llm/mock";

const rules = SEED_KEYWORDS.map((k, i) => ({ ...k, id: `r${i}` }));

describe("plan fixtures → local doc intel → keyword scan → heuristic extraction", () => {
  it("extracts the Bayou Terrebonne (420-page, direct spec) set with page-linked evidence", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "gw-"));
    const f = PLAN_FIXTURES[0]!;
    const file = path.join(dir, f.filename);
    await writeFile(file, await renderPlanPdf(f));
    const res = await createLocalDocIntel().extractText({ path: file, filename: f.filename });
    expect(res.pageCount).toBe(420);
    const hits = scanPages(res.pages.map((p) => p.text), rules);
    const top = topPages(hits, 8);
    expect(top).toContain(187);
    const out = heuristicExtract(res.pages.filter((p) => top.includes(p.page) || p.page <= 10));
    expect(out.spec_status).toBe("direct_ours");
    expect(out.est_sq_ft).toBe(48000);
    expect(out.bid_date).toBe("2027-01-21");
    expect(out.engineer_of_record.firm).toMatch(/Coastal Ridge/);
    expect(out.engineer_of_record.email).toBe("dthibodeaux@coastalridge-eng.com");
    expect(out.evidence.every((e) => e.page > 0)).toBe(true);
  }, 60_000);

  it("classifies the other fixtures", () => {
    const pages = (f: (typeof PLAN_FIXTURES)[number]) => Object.entries(f.pages).map(([p, text]) => ({ page: Number(p), text }));
    const tx = heuristicExtract(pages(PLAN_FIXTURES[1]!));
    expect(tx.spec_status).toBe("direct_competitor");
    expect(tx.est_sq_ft).toBe(35100); // 3,900 SY × 9
    const ga = heuristicExtract(pages(PLAN_FIXTURES[2]!));
    expect(ga.spec_status).toBe("value_engineer");
    expect(ga.est_sq_ft).toBe(26500);
    const small = heuristicExtract(pages(FEED_FIXTURES[1]!));
    expect(small.spec_status).toBe("value_engineer");
    expect(small.est_sq_ft).toBe(4200);
  });
});

describe("deterministic LLM", () => {
  it("drafts follow-ups in the rep's voice without AI", async () => {
    const llm = createDeterministicLlm("off");
    const { output, meta } = await llm.draft({ kind: "quote_followup", repName: "Emily Carter", projectName: "Levee", summary: "x", quoteNumber: "Q-1", amountUsd: 84000, touch: 1 });
    expect(output.body).toMatch(/Emily Carter/);
    expect(output.body).toMatch(/\$84,000/);
    expect(meta.model).toBe("deterministic");
  });
  it("regenerate varies the draft", () => {
    const a = templateDraft({ kind: "quote_followup", repName: "E", projectName: "P", summary: "", variant: 0 });
    const b = templateDraft({ kind: "quote_followup", repName: "E", projectName: "P", summary: "", variant: 1 });
    expect(a.body).not.toEqual(b.body);
  });
});

describe("Salesforce report fallback", () => {
  it("parses a report CSV with quoted fields", () => {
    const csv = 'Opportunity ID,Opportunity Name,Stage,Close Date,Amount,Groundwork ID\n006A,"Levee, Phase 2",Quoted,2027-01-30,"$84,000",GQ-26-0001\n';
    const opps = rowsToOpportunities(parseCsv(csv));
    expect(opps[0]).toMatchObject({ id: "006A", name: "Levee, Phase 2", amount: 84000, groundworkId: "GQ-26-0001" });
  });
});

describe("ConstructConnect email fallback", () => {
  it("parses alert blocks", () => {
    const body = `New projects matching "Erosion — Gulf":\n\nProject: Levee Toe Repair\nLocation: Lafitte, LA\nBid Date: 01/30/2027\nOwner: Jefferson Parish\nProject ID: 998877\nStage: Bidding\n\nProject: Canal Lining\nLocation: Belle Chasse, la\nBid Date: February 3, 2027\nProject ID: 998878\n`;
    const p = parseAlertEmail(body);
    expect(p).toHaveLength(2);
    expect(p[0]).toMatchObject({ name: "Levee Toe Repair", state: "LA", bidDate: "2027-01-30", sourceRef: "998877" });
    expect(p[1]!.bidDate).toBe("2027-02-03");
  });
});

describe("website webhook HMAC", () => {
  it("verifies signatures and rejects tampering", () => {
    const body = JSON.stringify({ name: "A", email: "a@b.co" });
    const sig = signPayload("s3cret", body);
    expect(verifySignature("s3cret", body, sig)).toBe(true);
    expect(verifySignature("s3cret", body + " ", sig)).toBe(false);
    expect(verifySignature("s3cret", body, null)).toBe(false);
  });
});

describe("local filestore", () => {
  it("creates the folder tree and refuses path traversal", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "gw-fs-"));
    const fs = createLocalFileStore(root);
    await fs.ensureProjectFolder("GQ-1 - Test", ["01 Plans & Specs"]);
    const f = await fs.put("GQ-1 - Test", "01 Plans & Specs", "a.pdf", new Uint8Array([1, 2, 3]));
    expect(Array.from(await fs.get(f.ref))).toEqual([1, 2, 3]);
    await expect(fs.get("local:../../etc/passwd")).rejects.toThrow(/escapes/);
  });
});
