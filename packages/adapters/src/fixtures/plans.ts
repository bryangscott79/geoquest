import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

/**
 * Synthetic plan sets used by the seed and the ConstructConnect mock.
 * They read like real bid documents: front-end specs, a bid schedule,
 * technical sections, and keyword-dense pages buried deep in long sets.
 */

export interface PlanFixture {
  sourceRef: string;
  name: string;
  city: string;
  state: string;
  ownerAgency: string;
  bidDate: string;
  designStage: string;
  description: string;
  filename: string;
  totalPages: number;
  /** page number → text. Pages not listed get filler text. */
  pages: Record<number, string>;
}

const FILLER = [
  "GENERAL REQUIREMENTS. The Contractor shall furnish all labor, materials, equipment and incidentals necessary to perform the Work in accordance with the Contract Documents. Coordinate all work with the Owner's representative.",
  "SUBMITTALS. Submit product data, shop drawings and samples in accordance with Section 01 33 00. Allow 21 calendar days for review. Resubmittals shall be clearly marked.",
  "MEASUREMENT AND PAYMENT. Quantities shown in the Bid Schedule are estimates for comparison of bids only. Payment will be made at the unit prices bid for the actual quantities installed and accepted.",
  "TRAFFIC CONTROL. Maintain traffic in accordance with the MUTCD. Lane closures shall be limited to the hours between 9:00 AM and 3:30 PM unless otherwise approved.",
  "QUALITY CONTROL. Testing shall be performed by an independent laboratory approved by the Engineer. Concrete cylinders shall be cast for each 50 cubic yards placed.",
  "EARTHWORK. Excavate to the lines and grades shown. Proof-roll subgrade and remove unsuitable material. Compact embankment in lifts not exceeding 8 inches loose thickness.",
  "SURVEY. The Contractor shall establish lines and grades from the control points shown on the Drawings and shall preserve all monuments.",
  "ENVIRONMENTAL PROTECTION. Install silt fence and turbidity barriers prior to any in-water work. Comply with all conditions of the USACE Section 404 permit.",
];

export const PLAN_FIXTURES: PlanFixture[] = [
  {
    sourceRef: "CC-2026-118842",
    name: "Bayou Terrebonne Channel Lining & Levee Toe Protection",
    city: "Houma",
    state: "LA",
    ownerAgency: "Terrebonne Levee & Conservation District",
    bidDate: "2027-01-21",
    designStage: "Bidding",
    description: "Channel lining and levee toe armoring along 1.8 miles of Bayou Terrebonne.",
    filename: "Bayou-Terrebonne-Channel-Lining_Plans-and-Specs.pdf",
    totalPages: 420,
    pages: {
      1: "TERREBONNE LEVEE & CONSERVATION DISTRICT\nBAYOU TERREBONNE CHANNEL LINING & LEVEE TOE PROTECTION\nHOUMA, LOUISIANA\nCONTRACT DOCUMENTS AND TECHNICAL SPECIFICATIONS\nEngineer of Record: Coastal Ridge Engineering, LLC\nDaniel Thibodeaux, P.E.  dthibodeaux@coastalridge-eng.com  (985) 555-0142\n1200 Grand Caillou Rd, Houma, LA 70363",
      3: "ADVERTISEMENT FOR BIDS\nSealed bids for the Bayou Terrebonne Channel Lining & Levee Toe Protection project will be received by the Terrebonne Levee & Conservation District until 2:00 PM local time on January 21, 2027, and then publicly opened and read aloud. A mandatory pre-bid conference will be held January 7, 2027.",
      9: "BID SCHEDULE\nItem 1  Mobilization  1 LS\nItem 2  Clearing and Grubbing  12 AC\nItem 3  Channel Excavation  38,500 CY\nItem 4  Fabric formed concrete revetment, 6-inch filter point mattress  48,000 SF\nItem 5  Geotextile filter fabric  52,000 SY\nItem 6  Toe trench excavation and backfill  9,400 LF\nItem 7  Turf reinforcement mat  6,200 SY",
      187: "SECTION 31 37 13 — FABRIC FORMED CONCRETE REVETMENT\nPART 1 — GENERAL\n1.1 SUMMARY. Channel lining and slope protection shall be fabric formed concrete revetment (concrete mattress) of the filter point type, placed by pumping fine aggregate concrete into a double-layer woven fabric form. The revetment shall extend into a toe trench at the bottom of slope as shown on the Drawings.\n1.2 SUBSTITUTIONS. No substitutions will be considered for this item.",
      188: "2.1 FABRIC FORMS. Fabric forms shall be woven of nylon or polyester multifilament yarns, double layer, joined at discrete points to form filter points. Mattress thickness 6 inches nominal. Provide anchor cables at 10 ft maximum spacing.\n2.2 FINE AGGREGATE CONCRETE. Minimum 28-day compressive strength 2,500 psi. Scour protection at the bridge abutments shall match the channel lining.",
      189: "3.1 INSTALLATION. Prepare slope to a smooth surface. Place geotextile underlayment. Deploy fabric forms, anchor at top-of-slope anchor trench and toe trench, then pump concrete from the bottom of slope upward. Erosion control measures shall remain in place until the revetment is accepted.",
      301: "DRAWING C-401 TYPICAL SECTION — CHANNEL LINING\nFABRIC FORMED CONCRETE REVETMENT 6\" FPM, 2.5H:1V SLOPE, TOE TRENCH 3'x3', TOP ANCHOR TRENCH 2'x2'. LEVEE TOE ARMORING STA 12+00 TO 107+50.",
    },
  },
  {
    sourceRef: "CC-2026-120415",
    name: "SR-87 Bridge Scour Countermeasures",
    city: "Port Lavaca",
    state: "TX",
    ownerAgency: "Texas Department of Transportation — Yoakum District",
    bidDate: "2027-02-09",
    designStage: "Bidding",
    description: "Scour countermeasures at bents 4–11 of the SR-87 crossing of Chocolate Bayou.",
    filename: "TxDOT-SR87-Scour-Countermeasures.pdf",
    totalPages: 64,
    pages: {
      1: "TEXAS DEPARTMENT OF TRANSPORTATION\nSR-87 BRIDGE SCOUR COUNTERMEASURES — CALHOUN COUNTY\nPrepared by: Gulfline Bridge Engineers, Inc.\nMaria Delgado, P.E.  mdelgado@gulfline-be.com  (361) 555-0190",
      2: "NOTICE TO CONTRACTORS. Proposals will be received electronically until 1:00 PM on February 9, 2027. Plans may be obtained through the TxDOT plans online system.",
      14: "SPECIAL SPECIFICATION 4127 — ARTICULATED CONCRETE BLOCK REVETMENT\nScour protection at Bents 4 through 11 shall be articulated concrete block (ACB) mats, cable-tied, Class 50 or heavier, placed on a geotextile filter. Hydraulic stability shall be demonstrated for the 100-year event (design velocity 11.5 ft/s).",
      15: "ACB MAT QUANTITIES. Provide 3,900 SY of articulated concrete block revetment including anchors and termination trenches. Cable concrete systems meeting the stability requirements will be accepted.",
      22: "SECTION 7 — RIPRAP. Riprap at the abutment toes shall be Type R-6, 24-inch thickness, 640 CY.",
    },
  },
  {
    sourceRef: "CC-2026-121007",
    name: "Port of Brunswick Berth 3 Shoreline Stabilization",
    city: "Brunswick",
    state: "GA",
    ownerAgency: "Georgia Ports Authority",
    bidDate: "2027-03-02",
    designStage: "Design development (90%)",
    description: "Shoreline stabilization and bulkhead toe protection adjacent to Berth 3.",
    filename: "GPA-Brunswick-Berth3-Shoreline-90pct.pdf",
    totalPages: 48,
    pages: {
      1: "GEORGIA PORTS AUTHORITY — COLONEL'S ISLAND TERMINAL\nBERTH 3 SHORELINE STABILIZATION — 90% DESIGN SUBMITTAL\nEngineer of Record: Tidewater Marine Consultants\nJ. Patel, P.E.  jpatel@tidewatermarine.com  (912) 555-0117",
      2: "BID INFORMATION. It is anticipated that bids will be due on March 2, 2027. Final bid date will be confirmed by addendum.",
      18: "SECTION 35 31 19 — SHORE PROTECTION\nShoreline protection along the port harbor frontage shall consist of riprap revetment over geotextile, or approved equal. Alternate systems, including fabric formed concrete mattresses, may be proposed as a value engineering alternate if hydraulic performance under wave action is equal or better.",
      19: "QUANTITIES. Revetment area approximately 26,500 SF between the bulkhead and the mean low water line. Toe protection to extend 10 ft beyond the bulkhead toe.",
    },
  },
];

/** Extra projects that appear in the ConstructConnect feed on first poll (not seeded). */
export const FEED_FIXTURES: PlanFixture[] = [
  {
    sourceRef: "CC-2026-122310",
    name: "Lake Marion Spillway Apron Scour Repair",
    city: "Santee",
    state: "SC",
    ownerAgency: "Santee Cooper",
    bidDate: "2027-02-25",
    designStage: "Bidding",
    description: "Scour repair downstream of the spillway apron.",
    filename: "SanteeCooper-LakeMarion-Spillway-Apron.pdf",
    totalPages: 36,
    pages: {
      1: "SANTEE COOPER — LAKE MARION SPILLWAY APRON SCOUR REPAIR\nDesign engineer: Palmetto Hydraulics PLLC\nR. Owens, P.E.  rowens@palmettohydraulics.com  (803) 555-0168",
      2: "Sealed bids will be received until 3:00 PM on February 25, 2027.",
      11: "SECTION 31 37 00 — SCOUR PROTECTION. Scour protection downstream of the spillway apron shall be fabric formed concrete mattress, articulating block type, 8-inch nominal, approximately 31,000 SF, with toe trench and cable anchorage.",
    },
  },
  {
    sourceRef: "CC-2026-122377",
    name: "Cypress Creek Detention Pond Outfall",
    city: "Tomball",
    state: "TX",
    ownerAgency: "Harris County Flood Control District",
    bidDate: "2027-01-28",
    designStage: "Bidding",
    description: "Detention pond outfall and small channel improvements.",
    filename: "HCFCD-Cypress-Creek-Outfall.pdf",
    totalPages: 22,
    pages: {
      2: "Bids are due January 28, 2027 at 10:00 AM.",
      9: "OUTFALL PROTECTION. Erosion control at the outfall shall be riprap or approved equal, approximately 4,200 SF of slope protection.",
    },
  },
];

export async function renderPlanPdf(f: PlanFixture): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(f.name);
  pdf.setProducer("Groundwork fixture generator");
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  for (let i = 1; i <= f.totalPages; i++) {
    const page = pdf.addPage([612, 792]);
    page.drawText(f.name.toUpperCase(), { x: 48, y: 760, size: 8, font: bold, color: rgb(0.2, 0.2, 0.2) });
    page.drawText(`Sheet ${i} of ${f.totalPages}`, { x: 500, y: 760, size: 8, font, color: rgb(0.4, 0.4, 0.4) });
    page.drawLine({ start: { x: 48, y: 752 }, end: { x: 564, y: 752 }, thickness: 0.5, color: rgb(0.6, 0.6, 0.6) });
    const body = f.pages[i] ?? FILLER[i % FILLER.length]!;
    let y = 724;
    for (const para of body.split("\n")) {
      for (const line of wrap(para, 96)) {
        page.drawText(line, { x: 48, y, size: 10, font, lineHeight: 13 });
        y -= 14;
        if (y < 60) break;
      }
      y -= 4;
    }
  }
  return pdf.save();
}

function wrap(text: string, width: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > width) {
      lines.push(cur.trim());
      cur = w;
    } else cur += " " + w;
  }
  if (cur.trim()) lines.push(cur.trim());
  return lines;
}
