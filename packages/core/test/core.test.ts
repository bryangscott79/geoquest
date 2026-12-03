import { describe, expect, it } from "vitest";
import {
  STAGES,
  TRANSITIONS,
  canTransition,
  type GuardContext,
  qualify,
  DEFAULT_CRITERIA,
  score,
  scanPages,
  topPages,
  termPattern,
  dedupeKey,
  similarity,
  findDuplicate,
  planFollowups,
  weightedForecast,
  totalsByMonth,
  buildPds,
  route,
  addDays,
  sizeTier,
  type KeywordRule,
} from "../src";

const ctx = (o: Partial<GuardContext> = {}): GuardContext => ({
  quoteCount: 0,
  poCount: 0,
  hasPds: false,
  drawingsApproved: false,
  hasShopDrawing: false,
  ...o,
});
const NOW = new Date("2026-12-03T12:00:00Z");

describe("state machine", () => {
  it("every transition target is a real stage", () => {
    for (const s of STAGES) for (const t of TRANSITIONS[s]) expect(STAGES).toContain(t);
  });
  it("rejects edges that aren't allowed", () => {
    const r = canTransition("DISCOVERED", "WON", ctx());
    expect(r.ok).toBe(false);
    expect(r.reasons[0]).toMatch(/Can't move/);
  });
  it("rejects a no-op", () => {
    expect(canTransition("QUOTED", "QUOTED", ctx()).ok).toBe(false);
  });
  it("can't reach QUOTED without a quote record", () => {
    expect(canTransition("PURSUING", "QUOTED", ctx()).ok).toBe(false);
    expect(canTransition("PURSUING", "QUOTED", ctx({ quoteCount: 1 })).ok).toBe(true);
  });
  it("can't reach WON without a PO", () => {
    expect(canTransition("QUOTED", "WON", ctx({ quoteCount: 1 })).ok).toBe(false);
    expect(canTransition("QUOTED", "WON", ctx({ quoteCount: 1, poCount: 1 })).ok).toBe(true);
  });
  it("can't reach SENT_TO_PLANT without PDS + approved drawings (reports both)", () => {
    const r = canTransition("DRAWINGS_APPROVED", "SENT_TO_PLANT", ctx());
    expect(r.ok).toBe(false);
    expect(r.reasons).toHaveLength(2);
    expect(canTransition("DRAWINGS_APPROVED", "SENT_TO_PLANT", ctx({ hasPds: true, drawingsApproved: true })).ok).toBe(true);
  });
  it("closed is terminal", () => {
    expect(TRANSITIONS.CLOSED).toEqual([]);
  });
});

describe("qualification", () => {
  const bid = "2027-01-15";
  it("direct specs always qualify, any size", () => {
    expect(qualify({ specStatus: "direct_ours", estSqFt: 500, estValueUsd: 1000, bidDate: bid }, DEFAULT_CRITERIA, NOW).qualified).toBe(true);
    expect(qualify({ specStatus: "direct_competitor", estSqFt: null, estValueUsd: null, bidDate: bid }, DEFAULT_CRITERIA, NOW).qualified).toBe(true);
  });
  it("value-engineer under 20,000 sq ft is filtered out", () => {
    const r = qualify({ specStatus: "value_engineer", estSqFt: 19_999, estValueUsd: 80_000, bidDate: bid }, DEFAULT_CRITERIA, NOW);
    expect(r.qualified).toBe(false);
    expect(r.reasons[0]).toMatch(/20,000/);
  });
  it("value-engineer ≥ 20,000 sq ft and ≥ $20K qualifies", () => {
    expect(qualify({ specStatus: "value_engineer", estSqFt: 25_000, estValueUsd: 60_000, bidDate: bid }, DEFAULT_CRITERIA, NOW).qualified).toBe(true);
  });
  it("value-engineer under $20K is filtered", () => {
    expect(qualify({ specStatus: "value_engineer", estSqFt: 25_000, estValueUsd: 15_000, bidDate: bid }, DEFAULT_CRITERIA, NOW).qualified).toBe(false);
  });
  it("must be before bid day", () => {
    const r = qualify({ specStatus: "direct_ours", estSqFt: 1, estValueUsd: 1, bidDate: "2026-11-01" }, DEFAULT_CRITERIA, NOW);
    expect(r.qualified).toBe(false);
    expect(r.urgency).toBe("overdue");
  });
  it("urgency buckets", () => {
    expect(qualify({ specStatus: "direct_ours", estSqFt: 1, estValueUsd: 1, bidDate: "2026-12-08" }, DEFAULT_CRITERIA, NOW).urgency).toBe("urgent");
    expect(qualify({ specStatus: "direct_ours", estSqFt: 1, estValueUsd: 1, bidDate: "2026-12-20" }, DEFAULT_CRITERIA, NOW).urgency).toBe("soon");
  });
  it("size tiers", () => {
    expect(sizeTier(300_000, DEFAULT_CRITERIA)).toBe("mega");
    expect(sizeTier(75_000, DEFAULT_CRITERIA)).toBe("sweet");
    expect(sizeTier(150_000, DEFAULT_CRITERIA)).toBe("good");
    expect(sizeTier(10_000, DEFAULT_CRITERIA)).toBe("small");
  });
  it("regions filter when configured", () => {
    const c = { ...DEFAULT_CRITERIA, regions: ["TX", "LA"] };
    expect(qualify({ specStatus: "direct_ours", estSqFt: 1, estValueUsd: 1, bidDate: bid, state: "FL" }, c, NOW).qualified).toBe(false);
    expect(qualify({ specStatus: "direct_ours", estSqFt: 1, estValueUsd: 1, bidDate: bid, state: "tx" }, c, NOW).qualified).toBe(true);
  });
});

const RULES: KeywordRule[] = [
  { id: "r1", term: "fabric formed concrete", kind: "product", weight: 10 },
  { id: "r2", term: "riprap", kind: "competitor", weight: 4 },
  { id: "r3", term: "ACB", kind: "competitor", weight: 5 },
  { id: "r4", term: "landscaping", kind: "exclude", weight: 3 },
];

describe("keyword scan", () => {
  it("matches across hyphens and whitespace, case-insensitive, whole word", () => {
    const re = termPattern("fabric formed concrete");
    expect("FABRIC-FORMED  Concrete mats".match(re)).toBeTruthy();
    expect("ACBs".match(termPattern("ACB"))).toBeFalsy();
  });
  it("records page and snippet", () => {
    const hits = scanPages(["nothing here", "Section 31 37 00: Riprap and fabric-formed concrete revetment."], RULES);
    expect(hits.map((h) => h.page)).toEqual([2, 2]);
    expect(hits[0]!.snippet).toMatch(/fabric-formed concrete/i);
  });
  it("ranks top pages by weighted density, ignoring net-negative pages", () => {
    const hits = scanPages(["riprap", "fabric formed concrete riprap", "landscaping landscaping"], RULES);
    expect(topPages(hits, 5)).toEqual([2, 1]);
  });
});

describe("scoring", () => {
  it("is explainable and bounded 0–100", () => {
    const hits = scanPages(["fabric formed concrete ".repeat(3) + "ACB riprap"], RULES);
    const s = score({ specStatus: "direct_competitor", estSqFt: 40_000, estValueUsd: 90_000, bidDate: "2027-02-01", hits, productTypes: ["acb"] }, DEFAULT_CRITERIA, NOW);
    expect(s.score).toBeGreaterThan(60);
    expect(s.score).toBeLessThanOrEqual(100);
    expect(s.factors.map((f) => f.key)).toEqual(["spec", "keywords", "size", "runway", "displacement"]);
    expect(s.factors.find((f) => f.key === "displacement")!.points).toBe(10);
    expect(s.factors.reduce((a, f) => a + f.points, 0)).toBe(s.score);
  });
  it("direct_ours outscores unknown with otherwise equal inputs", () => {
    const base = { estSqFt: 30_000, estValueUsd: 70_000, bidDate: "2027-02-01", hits: [], productTypes: [] };
    expect(score({ ...base, specStatus: "direct_ours" }, DEFAULT_CRITERIA, NOW).score).toBeGreaterThan(
      score({ ...base, specStatus: "unknown" }, DEFAULT_CRITERIA, NOW).score,
    );
  });
});

describe("dedupe", () => {
  it("normalizes names into a stable key", () => {
    expect(dedupeKey({ name: "The Bayou Channel Improvements, Phase 2", city: "Houma", state: "LA", bidDate: "2027-01-10" })).toBe(
      dedupeKey({ name: "bayou channel improvements phase 2", city: "Houma", state: "LA", bidDate: "2027-01-10" }),
    );
  });
  it("finds fuzzy duplicates within the same state", () => {
    const existing = [
      { id: "a", name: "SR-87 Bridge Scour Countermeasures", state: "TX" },
      { id: "b", name: "Harbor Bulkhead Replacement", state: "FL" },
    ];
    expect(findDuplicate({ id: "x", name: "SR 87 Bridge Scour Countermeasure", state: "TX" }, existing)?.id).toBe("a");
    expect(findDuplicate({ id: "x", name: "SR 87 Bridge Scour Countermeasure", state: "OK" }, existing)).toBeNull();
    expect(similarity("abc", "xyz")).toBeLessThan(0.2);
  });
});

describe("follow-up engine", () => {
  const sent = new Date("2026-11-01T15:00:00Z");
  const base = {
    id: "p1",
    name: "Levee Toe Armoring",
    assignedTo: "u-emily",
    bidDate: null,
    lastCustomerContactAt: null,
    engRequests: [],
    quotes: [{ id: "q1", number: "Q-1001", sentAt: sent, sentBy: "u-emily", amountUsd: 80_000 }],
  };
  it("no follow-up before 14 days", () => {
    const plans = planFollowups([{ ...base, stage: "QUOTED", stageEnteredAt: sent }], addDays(sent, 13));
    expect(plans.filter((p) => p.target === "customer")).toHaveLength(0);
  });
  it("14-day follow-up, then 28-day follow-up as the clock advances", () => {
    const p = { ...base, stage: "QUOTED" as const, stageEnteredAt: sent };
    expect(planFollowups([p], addDays(sent, 14)).filter((x) => x.target === "customer").map((x) => x.reason)).toEqual(["quote_14"]);
    expect(planFollowups([p], addDays(sent, 29)).filter((x) => x.target === "customer").map((x) => x.reason)).toEqual(["quote_28"]);
  });
  it("keys are stable so the sweep is idempotent", () => {
    const p = { ...base, stage: "QUOTED" as const, stageEnteredAt: sent };
    const a = planFollowups([p], addDays(sent, 15)).map((x) => x.key);
    const b = planFollowups([p], addDays(sent, 16)).map((x) => x.key);
    expect(a).toEqual(b);
  });
  it("a customer reply after the quote suppresses follow-up", () => {
    const p = { ...base, stage: "QUOTED" as const, stageEnteredAt: sent, lastCustomerContactAt: addDays(sent, 3) };
    expect(planFollowups([p], addDays(sent, 20)).filter((x) => x.target === "customer")).toHaveLength(0);
  });
  it("nudges the engineer when sales is waiting on a takeoff", () => {
    const p = {
      ...base,
      quotes: [],
      stage: "TAKEOFF_REQUESTED" as const,
      stageEnteredAt: NOW,
      engRequests: [{ id: "e1", type: "takeoff", requestedBy: "u-emily", assignee: "u-nelson", due: addDays(NOW, -1), status: "open", createdAt: addDays(NOW, -4) }],
    };
    const w = planFollowups([p], NOW).find((x) => x.reason === "waiting_on_you");
    expect(w?.assignee).toBe("u-nelson");
    expect(w?.summary).toMatch(/Sales is waiting on you/);
  });
  it("stage SLA breach produces an internal nudge", () => {
    const p = { ...base, quotes: [], stage: "PURSUING" as const, stageEnteredAt: addDays(NOW, -20) };
    expect(planFollowups([p], NOW).some((x) => x.reason === "stage_sla")).toBe(true);
  });
  it("pre-bid nudge at bid − 7 with no contact", () => {
    const p = { ...base, quotes: [], stage: "QUALIFIED" as const, stageEnteredAt: NOW, bidDate: "2026-12-09" };
    expect(planFollowups([p], NOW).some((x) => x.reason === "pre_bid")).toBe(true);
  });
});

describe("forecast", () => {
  it("weights value by stage probability, by month and product type", () => {
    const cells = weightedForecast([
      { id: "1", stage: "QUOTED", valueUsd: 100_000, sqFt: 40_000, productType: "fabric_formed_concrete", expectedDate: "2027-01-10" },
      { id: "2", stage: "WON", valueUsd: 50_000, sqFt: 20_000, productType: "fabric_formed_concrete", expectedDate: "2027-01-20" },
      { id: "3", stage: "LOST", valueUsd: 999_999, sqFt: 1, productType: "acb", expectedDate: "2027-01-20" },
    ]);
    expect(cells).toHaveLength(1);
    expect(cells[0]!.weightedUsd).toBeCloseTo(100_000 * 0.35 + 50_000);
    expect(totalsByMonth(cells)[0]!.month).toBe("2027-01");
  });
});

describe("PDS", () => {
  it("fills every field from quote + PO + project", () => {
    const { data, missing } = buildPds({
      project: { id: "p", number: "GQ-26-0142", name: "Levee", city: "Houma", state: "LA" },
      leadSalesperson: { name: "Emily Carter" },
      quote: { number: "Q-1", amountUsd: 84_000, sqFt: 32_000, productType: "fabric_formed_concrete" },
      po: { poNumber: "PO-77", receivedAt: NOW, billTo: { name: "Acme", line1: "1 Main" }, shipTo: { name: "Site", line1: "Levee Rd" } },
    });
    expect(missing).toEqual([]);
    expect(data.unitPriceUsd).toBe(2.63);
  });
  it("reports missing fields", () => {
    const { missing } = buildPds({ project: { id: "p", number: "N", name: "x" }, leadSalesperson: null, quote: null, po: null });
    expect(missing).toContain("poNumber");
    expect(missing).toContain("shipTo");
  });
});

describe("routing", () => {
  it("routes by territory and notifies leadership on megas", () => {
    const r = route({ state: "la", tier: "mega" }, [{ name: "Gulf", states: ["LA", "TX"], ownerId: "u1" }], { leadershipIds: ["boss"] });
    expect(r.assignedTo).toBe("u1");
    expect(r.notify).toEqual(["boss"]);
  });
});
