import { PDFDocument, StandardFonts } from "pdf-lib";
import {
  closeDb,
  getDb,
  users,
  keywordRules,
  criteria,
  organizations,
  contacts,
  projects,
  projectContacts,
  quotes,
  pos,
  engRequests,
  production,
  activities,
  documents,
  settings,
  sql,
  eq,
} from "@gw/db";
import { SEED_KEYWORDS, DEFAULT_CRITERIA, DEFAULT_STAGE_SLA_DAYS, DEFAULT_STAGE_PROBABILITY, dedupeKey, addDays, type Stage, type Territory } from "@gw/core";
import { PLAN_FIXTURES, renderPlanPdf } from "@gw/adapters";
import { makeCtx, SYSTEM } from "./context";
import { addDocument, scanDocument } from "./intel";
import { generatePds } from "./commercial";
import { rescore, ensureProjectFolder } from "./projects";
import { sweepFollowups } from "./followups";

process.env.JOBS_INLINE = "none"; // seed drives scans itself

async function main() {
  const db = getDb();
  const ctx = makeCtx(SYSTEM, { log: () => {} });
  const now = ctx.now();
  const ago = (d: number) => addDays(now, -d);
  const ahead = (d: number) => addDays(now, d).toISOString().slice(0, 10);

  const [{ n }] = (await db.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM users`)) as unknown as [{ n: number }];
  if (n > 0 && !process.argv.includes("--force")) {
    console.log("Database already seeded (use `pnpm db:reset` to start over).");
    await closeDb();
    process.exit(0);
  }

  // ── Users (5 roles) ─────────────────────────────────────────────
  const u = await db
    .insert(users)
    .values([
      { name: "Emily", email: "emily@geoquest.example", role: "sales", territory: "Gulf", title: "Sales — GeoQuest Geosynthetics" },
      { name: "Marcus Webb", email: "marcus@geoquest.example", role: "sales", territory: "Atlantic", title: "Regional Sales Manager" },
      { name: "Nelson", email: "nelson@geoquest.example", role: "engineering", title: "Project Engineer" },
      { name: "Dana Whitfield", email: "dana@geoquest.example", role: "leadership", title: "General Manager" },
      { name: "Franklin Plant", email: "plant@geoquest.example", role: "plant_viewer", title: "Franklin, KY plant" },
      { name: "GFW Admin", email: "admin@gofightwin.example", role: "admin", title: "Go Fight Win" },
    ])
    .returning();
  const [emily, marcus, nelson] = [u[0]!, u[1]!, u[2]!];

  await db.insert(keywordRules).values(SEED_KEYWORDS.map((k) => ({ ...k, category: k.category ?? null })));
  await db.insert(criteria).values({ name: "Phase 1 default", rule: DEFAULT_CRITERIA, version: 1, active: true });
  const territories: Territory[] = [
    { name: "Gulf", states: ["TX", "LA", "MS", "AL", "FL", "OK", "AR"], ownerId: emily.id },
    { name: "Atlantic", states: ["GA", "SC", "NC", "VA", "MD", "DE", "NJ", "NY", "PA", "TN", "KY"], ownerId: marcus.id },
  ];
  await db.insert(settings).values([
    { key: "territories", value: territories },
    { key: "default_owner_id", value: emily.id },
    { key: "stage_sla_days", value: DEFAULT_STAGE_SLA_DAYS },
    { key: "stage_probabilities", value: DEFAULT_STAGE_PROBABILITY },
  ]);

  // ── Organizations & contacts ────────────────────────────────────
  const orgs = await db
    .insert(organizations)
    .values([
      { name: "Bayou State Marine Contractors", type: "contractor", region: "LA" },
      { name: "Lone Star Heavy Civil", type: "contractor", region: "TX" },
      { name: "Carolina Coastal Builders", type: "contractor", region: "SC" },
      { name: "Atlas Hydraulic Engineers", type: "engineer", region: "TX" },
      { name: "Piedmont Water Resources Group", type: "engineer", region: "NC" },
      { name: "Gulf Coast Supply Co.", type: "distributor", region: "AL" },
    ])
    .returning();
  const cts = await db
    .insert(contacts)
    .values([
      { orgId: orgs[0]!.id, name: "Ray Guidry", title: "Chief Estimator", email: "rguidry@bayoustatemarine.example", phone: "(985) 555-0110", role: "estimator", source: "seed" },
      { orgId: orgs[1]!.id, name: "Tasha Nguyen", title: "Project Manager", email: "tnguyen@lonestarhc.example", phone: "(713) 555-0133", role: "pm", source: "seed" },
      { orgId: orgs[2]!.id, name: "Will Harrell", title: "Purchasing", email: "wharrell@carolinacoastal.example", phone: "(843) 555-0177", role: "buyer", source: "seed" },
      { orgId: orgs[3]!.id, name: "Priya Raman, P.E.", title: "Senior Hydraulic Engineer", email: "praman@atlashydraulic.example", phone: "(512) 555-0122", role: "engineer_of_record", source: "seed" },
      { orgId: orgs[4]!.id, name: "Ben Okafor, P.E.", title: "Water Resources Lead", email: "bokafor@piedmontwrg.example", phone: "(919) 555-0155", role: "engineer_of_record", source: "seed" },
      { orgId: orgs[5]!.id, name: "Carla Mendes", title: "Inside Sales", email: "cmendes@gulfcoastsupply.example", phone: "(251) 555-0109", role: "buyer", source: "seed" },
    ])
    .returning();

  // ── 20 projects across every stage ──────────────────────────────
  type Spec = "direct_ours" | "direct_competitor" | "value_engineer" | "unknown";
  interface P {
    name: string; city: string; state: string; stage: Stage; daysInStage: number; spec: Spec; sqft: number | null; value: number | null;
    bid: number | null; owner: string; gc?: number; eor?: number; agency: string; product?: string; quoteAgo?: number; source?: "constructconnect" | "website" | "manual" | "outreach";
  }
  const P: P[] = [
    { name: "Calcasieu Ship Channel Bank Stabilization", city: "Lake Charles", state: "LA", stage: "DISCOVERED", daysInStage: 1, spec: "unknown", sqft: null, value: null, bid: 34, owner: emily.id, agency: "Port of Lake Charles", source: "constructconnect" },
    { name: "Brazos River FM 2004 Bridge Scour Retrofit", city: "Freeport", state: "TX", stage: "QUALIFIED", daysInStage: 3, spec: "direct_competitor", sqft: 22_000, value: 55_000, bid: 19, owner: emily.id, eor: 3, agency: "TxDOT Houston District", source: "constructconnect" },
    { name: "Neuse River Greenway Outfall Protection", city: "Raleigh", state: "NC", stage: "QUALIFIED", daysInStage: 6, spec: "value_engineer", sqft: 24_500, value: 61_000, bid: 6, owner: marcus.id, eor: 4, agency: "City of Raleigh", source: "constructconnect" },
    { name: "Mobile Bay Causeway Shoreline Armoring", city: "Spanish Fort", state: "AL", stage: "PURSUING", daysInStage: 4, spec: "direct_ours", sqft: 31_000, value: 78_000, bid: 25, owner: emily.id, gc: 5, agency: "ALDOT", source: "outreach" },
    { name: "Savannah Harbor Berth 6 Toe Protection", city: "Savannah", state: "GA", stage: "PURSUING", daysInStage: 18, spec: "value_engineer", sqft: 120_000, value: 290_000, bid: 40, owner: marcus.id, agency: "Georgia Ports Authority", source: "constructconnect" },
    { name: "Atchafalaya Basin Levee Toe Repair", city: "Morgan City", state: "LA", stage: "TAKEOFF_REQUESTED", daysInStage: 6, spec: "direct_ours", sqft: 38_000, value: 92_000, bid: 15, owner: emily.id, gc: 0, agency: "USACE New Orleans District", source: "constructconnect" },
    { name: "Clear Creek Channel Lining Phase 3", city: "League City", state: "TX", stage: "TAKEOFF_REQUESTED", daysInStage: 2, spec: "direct_competitor", sqft: 27_000, value: 66_000, bid: 22, owner: emily.id, gc: 1, eor: 3, agency: "Harris County Flood Control District", source: "website" },
    { name: "Myrtle Beach Swash Outfall Scour Pad", city: "Myrtle Beach", state: "SC", stage: "QUOTED", daysInStage: 5, spec: "direct_ours", sqft: 18_400, value: 52_000, bid: 9, owner: marcus.id, gc: 2, agency: "City of Myrtle Beach", product: "fabric_formed_concrete", quoteAgo: 5 },
    { name: "Port Arthur Seawall Toe Revetment", city: "Port Arthur", state: "TX", stage: "QUOTED", daysInStage: 16, spec: "direct_competitor", sqft: 41_000, value: 98_500, bid: 12, owner: emily.id, gc: 1, agency: "Jefferson County Drainage District 7", product: "fabric_formed_concrete", quoteAgo: 16 },
    { name: "Pascagoula River Boat Launch Slope Protection", city: "Pascagoula", state: "MS", stage: "FOLLOW_UP", daysInStage: 9, spec: "value_engineer", sqft: 21_500, value: 49_000, bid: 3, owner: emily.id, gc: 5, agency: "Jackson County", product: "fabric_formed_concrete", quoteAgo: 30 },
    { name: "Cape Fear Lock & Dam 1 Spillway Apron", city: "Riegelwood", state: "NC", stage: "FOLLOW_UP", daysInStage: 4, spec: "direct_ours", sqft: 64_000, value: 265_000, bid: 18, owner: marcus.id, eor: 4, gc: 2, agency: "USACE Wilmington District", product: "fabric_formed_concrete", quoteAgo: 15 },
    { name: "Galveston Offatts Bayou Bulkhead Toe", city: "Galveston", state: "TX", stage: "WON", daysInStage: 2, spec: "direct_ours", sqft: 29_000, value: 74_000, bid: -10, owner: emily.id, gc: 1, agency: "City of Galveston", product: "fabric_formed_concrete", quoteAgo: 40 },
    { name: "Houma Navigation Canal Floodgate Scour Mat", city: "Houma", state: "LA", stage: "SHOP_DRAWINGS", daysInStage: 12, spec: "direct_ours", sqft: 36_000, value: 88_000, bid: -30, owner: emily.id, gc: 0, agency: "Terrebonne Levee & Conservation District", product: "fabric_formed_concrete", quoteAgo: 60 },
    { name: "Wilmington Greenfield Lake Dam Spillway", city: "Wilmington", state: "NC", stage: "DRAWINGS_APPROVED", daysInStage: 1, spec: "direct_ours", sqft: 15_500, value: 46_000, bid: -40, owner: marcus.id, gc: 2, eor: 4, agency: "City of Wilmington", product: "fabric_formed_concrete", quoteAgo: 70 },
    { name: "Corpus Christi Ship Channel Barge Dock Slope", city: "Corpus Christi", state: "TX", stage: "SENT_TO_PLANT", daysInStage: 2, spec: "value_engineer", sqft: 52_000, value: 131_000, bid: -45, owner: emily.id, gc: 1, agency: "Port of Corpus Christi", product: "fabric_formed_concrete", quoteAgo: 80 },
    { name: "Biloxi Back Bay Shoreline Restoration", city: "Biloxi", state: "MS", stage: "IN_PRODUCTION", daysInStage: 8, spec: "direct_ours", sqft: 44_000, value: 104_000, bid: -60, owner: emily.id, gc: 5, agency: "Mississippi DMR", product: "fabric_formed_concrete", quoteAgo: 95 },
    { name: "Charleston Harbor Pier Scour Repair", city: "North Charleston", state: "SC", stage: "READY_TO_SHIP", daysInStage: 1, spec: "direct_competitor", sqft: 26_000, value: 69_000, bid: -75, owner: marcus.id, gc: 2, agency: "SC Ports Authority", product: "fabric_formed_concrete", quoteAgo: 110 },
    { name: "Lake Pontchartrain Outfall Canal Lining", city: "Metairie", state: "LA", stage: "SHIPPED", daysInStage: 6, spec: "direct_ours", sqft: 33_000, value: 81_000, bid: -100, owner: emily.id, gc: 0, agency: "SLFPA-East", product: "fabric_formed_concrete", quoteAgo: 140 },
    { name: "Tampa Bypass Canal S-160 Apron", city: "Tampa", state: "FL", stage: "LOST", daysInStage: 20, spec: "direct_competitor", sqft: 30_000, value: 72_000, bid: -25, owner: emily.id, agency: "SWFWMD", product: "fabric_formed_concrete", quoteAgo: 50 },
    { name: "Shreveport Cross Bayou Culvert Outlet", city: "Shreveport", state: "LA", stage: "DISMISSED", daysInStage: 30, spec: "value_engineer", sqft: 3_200, value: 8_000, bid: -5, owner: emily.id, agency: "City of Shreveport" },
  ];

  const yy = String(now.getUTCFullYear()).slice(2);
  const created: Array<{ id: string; p: P; number: string }> = [];
  let seq = 1;
  for (const p of P) {
    const number = `GQ-${yy}-${String(seq++).padStart(4, "0")}`;
    const bidDate = p.bid == null ? null : ahead(p.bid);
    const [row] = await db
      .insert(projects)
      .values({
        number,
        name: p.name,
        source: p.source ?? "constructconnect",
        sourceRef: p.source === "constructconnect" ? `CC-2026-${110000 + seq * 37}` : null,
        city: p.city,
        state: p.state,
        ownerAgency: p.agency,
        bidDate,
        designStage: "Bidding",
        specStatus: p.spec,
        productTypes: p.product ? [p.product] : p.spec === "direct_competitor" ? ["acb"] : p.spec === "direct_ours" ? ["fabric_formed_concrete"] : [],
        estSqFt: p.sqft,
        estValueUsd: p.value,
        stage: p.stage,
        stageEnteredAt: ago(p.daysInStage),
        assignedTo: p.owner,
        dedupeKey: dedupeKey({ name: p.name, city: p.city, state: p.state, bidDate }),
        createdAt: ago(p.daysInStage + 10),
        updatedAt: ago(Math.min(p.daysInStage, 1)),
      })
      .returning();
    created.push({ id: row!.id, p, number });
    if (p.gc != null) await db.insert(projectContacts).values({ projectId: row!.id, contactId: cts[p.gc]!.id, relation: "gc" });
    if (p.eor != null) await db.insert(projectContacts).values({ projectId: row!.id, contactId: cts[p.eor]!.id, relation: "eor" });
    await db.insert(activities).values({ projectId: row!.id, actorId: null, kind: "created", toStage: "DISCOVERED", note: `Created from ${p.source ?? "constructconnect"}`, createdAt: ago(p.daysInStage + 10) });
    if (p.stage !== "DISCOVERED")
      await db.insert(activities).values({ projectId: row!.id, actorId: p.owner, kind: "stage_change", fromStage: "DISCOVERED", toStage: p.stage, note: "Seeded", createdAt: ago(p.daysInStage) });

    if (p.quoteAgo != null) {
      await db.insert(quotes).values({ projectId: row!.id, number: `Q-${yy}${String(1000 + seq)}`, amountUsd: p.value, sqFt: p.sqft, productType: p.product ?? "fabric_formed_concrete", sentAt: ago(p.quoteAgo), sentBy: p.owner, createdAt: ago(p.quoteAgo) });
    }
    const delivery: Stage[] = ["WON", "SHOP_DRAWINGS", "DRAWINGS_APPROVED", "SENT_TO_PLANT", "IN_PRODUCTION", "READY_TO_SHIP", "SHIPPED"];
    if (delivery.includes(p.stage)) {
      const gc = p.gc != null ? orgs[[0, 1, 2, 3, 4, 5][p.gc]!] : null;
      await db.insert(pos).values({
        projectId: row!.id,
        poNumber: `PO-${p.state}-${40000 + seq * 13}`,
        billTo: { name: gc?.name ?? p.agency, line1: "100 Commerce St", city: p.city, state: p.state, zip: "00000" },
        shipTo: { name: `${p.name} — jobsite`, attn: "Site superintendent", line1: "Jobsite gate 2", city: p.city, state: p.state },
        receivedAt: ago(p.daysInStage + 3),
      });
    }
    if (p.stage === "TAKEOFF_REQUESTED")
      await db.insert(engRequests).values({ projectId: row!.id, type: "takeoff", requestedBy: p.owner, assignee: nelson.id, due: addDays(now, p.daysInStage > 4 ? -1 : 3), status: p.daysInStage > 4 ? "in_progress" : "open", note: "Plan + sections attached; need sq ft incl. toe and anchor trenches.", createdAt: ago(p.daysInStage) });
    if (p.stage === "SHOP_DRAWINGS")
      await db.insert(engRequests).values({ projectId: row!.id, type: "drawings", requestedBy: p.owner, assignee: nelson.id, due: addDays(now, -2), status: "in_progress", note: "Strip layout for plant.", createdAt: ago(p.daysInStage) });
    if (["IN_PRODUCTION", "READY_TO_SHIP", "SHIPPED", "SENT_TO_PLANT"].includes(p.stage))
      await db.insert(production).values({
        projectId: row!.id,
        status: p.stage === "IN_PRODUCTION" ? "pct" : p.stage === "READY_TO_SHIP" ? "ready" : p.stage === "SHIPPED" ? "shipped" : "queued",
        pct: p.stage === "IN_PRODUCTION" ? 60 : null,
        estComplete: ahead(p.stage === "IN_PRODUCTION" ? 9 : 2),
        note: p.stage === "IN_PRODUCTION" ? "Panels 1–14 sewn; 15–24 this week." : null,
      });
    if (p.stage === "PURSUING" && p.daysInStage < 10)
      await db.update(projects).set({ lastCustomerContactAt: ago(2) }).where(eq(projects.id, row!.id));
  }

  // Folders + PDS + shop drawings for delivery-stage jobs
  const placeholderPdf = async (title: string) => {
    const d = await PDFDocument.create();
    const f = await d.embedFont(StandardFonts.Helvetica);
    d.addPage([792, 612]).drawText(title, { x: 48, y: 560, size: 14, font: f });
    return d.save();
  };
  for (const c of created) {
    if (["DISCOVERED", "DISMISSED"].includes(c.p.stage)) continue;
    await ensureProjectFolder(ctx, c.id);
    if (["SHOP_DRAWINGS", "DRAWINGS_APPROVED", "SENT_TO_PLANT", "IN_PRODUCTION", "READY_TO_SHIP", "SHIPPED"].includes(c.p.stage))
      await addDocument(ctx, c.id, { filename: `${c.number} Shop Drawings Rev A.pdf`, bytes: await placeholderPdf(`${c.number} SHOP DRAWINGS — strip layout (placeholder)`), kind: "shop_drawing" });
    if (["SENT_TO_PLANT", "IN_PRODUCTION", "READY_TO_SHIP", "SHIPPED", "WON", "DRAWINGS_APPROVED"].includes(c.p.stage)) await generatePds(ctx, c.id);
    if (["SENT_TO_PLANT", "IN_PRODUCTION", "READY_TO_SHIP", "SHIPPED", "DRAWINGS_APPROVED"].includes(c.p.stage))
      await db.insert(activities).values({ projectId: c.id, actorId: nelson.id, kind: "drawings_approved", note: "Shop drawings approved by EOR" });
  }

  // ── 3 sample plan sets → full Doc Intel pipeline ────────────────
  for (const f of PLAN_FIXTURES) {
    const number = `GQ-${yy}-${String(seq++).padStart(4, "0")}`;
    const [row] = await db
      .insert(projects)
      .values({
        number,
        name: f.name,
        source: "constructconnect",
        sourceRef: f.sourceRef,
        url: `https://app.constructconnect.com/project/${f.sourceRef}`,
        city: f.city,
        state: f.state,
        ownerAgency: f.ownerAgency,
        designStage: f.designStage,
        description: f.description,
        dedupeKey: dedupeKey({ name: f.name, city: f.city, state: f.state, bidDate: f.bidDate }),
        createdAt: ago(0),
      })
      .returning();
    await db.insert(activities).values({ projectId: row!.id, actorId: null, kind: "created", toStage: "DISCOVERED", note: "Created from constructconnect" });
    const { document } = await addDocument(ctx, row!.id, { filename: f.filename, bytes: await renderPlanPdf(f), kind: "plans" });
    process.stdout.write(`  scanning ${f.filename} (${f.totalPages} pages)… `);
    const r = await scanDocument(ctx, document.id);
    console.log(`${r.hits} hits`);
  }

  for (const c of created) await rescore(ctx, c.id);
  const fu = await sweepFollowups(ctx);

  console.log(`✓ seeded ${u.length} users, ${created.length + PLAN_FIXTURES.length} projects, ${fu.length} follow-ups`);
  console.log("  Dev login: any seeded email (e.g. emily@geoquest.example) — no password in dev mode.");
  await closeDb();
  process.exit(0); // adapter connection pools (e.g. the db FileStore) would otherwise keep the process alive
}

main().catch(async (e) => {
  console.error(e);
  await closeDb();
  process.exit(1);
});
