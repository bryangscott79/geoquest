export const SPEC_STATUSES = ["direct_ours", "direct_competitor", "value_engineer", "unknown"] as const;
export type SpecStatus = (typeof SPEC_STATUSES)[number];

export const PRODUCT_TYPES = ["fabric_formed_concrete", "acb", "riprap", "geotextile", "other"] as const;
export type ProductType = (typeof PRODUCT_TYPES)[number];

export const APPLICATIONS = ["channel_lining", "slope_protection", "scour", "shoreline", "port_harbor"] as const;
export type Application = (typeof APPLICATIONS)[number];

export const SPEC_STATUS_LABEL: Record<SpecStatus, string> = {
  direct_ours: "Direct spec (ours)",
  direct_competitor: "Competitor spec",
  value_engineer: "Value-engineer",
  unknown: "Unknown",
};

export const PRODUCT_LABEL: Record<ProductType, string> = {
  fabric_formed_concrete: "Fabric-formed concrete",
  acb: "ACB / cable concrete",
  riprap: "Riprap",
  geotextile: "Geosynthetic reinforcement",
  other: "Other",
};

export type KeywordKind = "include" | "exclude" | "competitor" | "product";

export interface KeywordRule {
  id: string;
  term: string;
  kind: KeywordKind;
  weight: number;
  category?: string | null;
  active?: boolean;
}

export interface KeywordHit {
  ruleId: string;
  term: string;
  kind: KeywordKind;
  page: number;
  snippet: string;
  weight: number;
}

export interface Evidence {
  page: number;
  quote: string;
}

/** Shape the LLM extraction must return (validated with Zod in adapters). */
export interface PlanExtraction {
  product_types: ProductType[];
  spec_status: SpecStatus;
  est_sq_ft: number | null;
  sq_ft_basis: string;
  applications: Application[];
  engineer_of_record: { firm: string; name: string; email: string; phone: string };
  bid_date: string | null;
  evidence: Evidence[];
  confidence: number;
}
