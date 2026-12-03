/**
 * Project Data Sheet assembly — filled from quote + PO + project with no re-keying. [C]
 * Pure: returns the data and the list of missing fields; rendering lives in services.
 */

export interface Address {
  name?: string;
  attn?: string;
  line1?: string;
  line2?: string;
  city?: string;
  state?: string;
  zip?: string;
  phone?: string;
}

export interface PdsInput {
  project: { id: string; number: string; name: string; city?: string | null; state?: string | null };
  leadSalesperson: { name: string; email?: string | null } | null;
  quote: { number: string; amountUsd: number | null; sqFt: number | null; productType: string | null } | null;
  po: { poNumber: string; billTo: Address | null; shipTo: Address | null; receivedAt: Date } | null;
  engineer?: { firm?: string | null; name?: string | null } | null;
  customer?: { name?: string | null } | null;
}

export interface PdsData {
  projectNumber: string;
  projectName: string;
  location: string;
  leadSalesperson: string;
  poNumber: string;
  poReceived: string;
  productType: string;
  quantitySqFt: number | null;
  priceUsd: number | null;
  unitPriceUsd: number | null;
  quoteNumber: string;
  billTo: Address;
  shipTo: Address;
  engineerOfRecord: string;
  customer: string;
}

export const PDS_REQUIRED: Array<keyof PdsData> = [
  "projectNumber",
  "leadSalesperson",
  "poNumber",
  "productType",
  "quantitySqFt",
  "priceUsd",
];

export function buildPds(input: PdsInput): { data: PdsData; missing: string[] } {
  const qty = input.quote?.sqFt ?? null;
  const price = input.quote?.amountUsd ?? null;
  const data: PdsData = {
    projectNumber: input.project.number,
    projectName: input.project.name,
    location: [input.project.city, input.project.state].filter(Boolean).join(", "),
    leadSalesperson: input.leadSalesperson?.name ?? "",
    poNumber: input.po?.poNumber ?? "",
    poReceived: input.po ? input.po.receivedAt.toISOString().slice(0, 10) : "",
    productType: input.quote?.productType ?? "",
    quantitySqFt: qty,
    priceUsd: price,
    unitPriceUsd: qty && price ? Math.round((price / qty) * 100) / 100 : null,
    quoteNumber: input.quote?.number ?? "",
    billTo: input.po?.billTo ?? {},
    shipTo: input.po?.shipTo ?? {},
    engineerOfRecord: [input.engineer?.firm, input.engineer?.name].filter(Boolean).join(" — "),
    customer: input.customer?.name ?? input.po?.billTo?.name ?? "",
  };
  const missing = PDS_REQUIRED.filter((k) => data[k] === "" || data[k] == null).map(String);
  if (!data.shipTo.line1) missing.push("shipTo");
  if (!data.billTo.line1) missing.push("billTo");
  return { data, missing };
}

/** Standard project folder tree created on QUALIFIED (auto-foldering). [C] */
export const PROJECT_SUBFOLDERS = [
  "01 Plans & Specs",
  "02 Addenda",
  "03 Takeoff",
  "04 Quote",
  "05 PO",
  "06 Shop Drawings",
  "07 Project Data Sheet",
  "08 Production & Shipping",
  "09 Correspondence",
] as const;

export function projectFolderName(p: { number: string; name: string; state?: string | null }): string {
  const clean = p.name.replace(/[\\/:*?"<>|#%]/g, "").replace(/\s+/g, " ").trim().slice(0, 80);
  return `${p.number} - ${clean}${p.state ? ` (${p.state})` : ""}`;
}

export const DOC_KIND_FOLDER: Record<string, (typeof PROJECT_SUBFOLDERS)[number]> = {
  plans: "01 Plans & Specs",
  specs: "01 Plans & Specs",
  addendum: "02 Addenda",
  takeoff: "03 Takeoff",
  quote: "04 Quote",
  po: "05 PO",
  shop_drawing: "06 Shop Drawings",
  pds: "07 Project Data Sheet",
  other: "09 Correspondence",
};
