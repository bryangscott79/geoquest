import type { Application, Evidence, PlanExtraction, ProductType, SpecStatus } from "./types";

/**
 * Deterministic extractor. Used when LLM_MODE=mock|off, and as a cross-check on
 * LLM output. Regex over plan text; every field cites its page.
 */

interface Page {
  page: number;
  text: string;
}

const MONTHS = "january|february|march|april|may|june|july|august|september|october|november|december";

const PRODUCT_PATTERNS: Array<[ProductType, RegExp]> = [
  ["fabric_formed_concrete", /\bfabric[\s-]*formed\s+concrete\b|\bconcrete\s+mattress(es)?\b|\bfabric[\s-]*formed\s+(revetment|mat)/i],
  ["acb", /\barticulated\s+concrete\s+blocks?\b|\bACB\b|\bcable[\s-]*concrete\b/i],
  ["riprap", /\brip[\s-]?rap\b|\brock\s+armou?r\b/i],
  ["geotextile", /\bgeotextile\b|\bgeogrid\b|\bgeosynthetic\b/i],
];

const APP_PATTERNS: Array<[Application, RegExp]> = [
  ["channel_lining", /\bchannel\s+lining\b|\bditch\s+lining\b/i],
  ["slope_protection", /\bslope\s+protection\b|\bembankment\s+protection\b/i],
  ["scour", /\bscour\b/i],
  ["shoreline", /\bshoreline\b|\bwave\s+action\b|\bcoastal\b/i],
  ["port_harbor", /\bharbou?r\b|\bport\b|\bwharf\b|\bbulkhead\b/i],
];

function firstMatch(pages: Page[], re: RegExp): { page: number; match: RegExpMatchArray } | null {
  for (const p of pages) {
    const m = p.text.match(re);
    if (m) return { page: p.page, match: m };
  }
  return null;
}

function quote(text: string, idx: number, len: number): string {
  const s = Math.max(0, idx - 60);
  const e = Math.min(text.length, idx + len + 60);
  return text.slice(s, e).replace(/\s+/g, " ").trim();
}

export function parseUsDate(s: string): string | null {
  const m1 = s.match(new RegExp(`(${MONTHS})\\s+(\\d{1,2}),?\\s+(\\d{4})`, "i"));
  if (m1) {
    const month = MONTHS.split("|").indexOf(m1[1]!.toLowerCase()) + 1;
    return `${m1[3]}-${String(month).padStart(2, "0")}-${m1[2]!.padStart(2, "0")}`;
  }
  const m2 = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m2) return `${m2[3]}-${m2[1]!.padStart(2, "0")}-${m2[2]!.padStart(2, "0")}`;
  return null;
}

export function heuristicExtract(pages: Page[]): PlanExtraction {
  const evidence: Evidence[] = [];
  const all = pages.map((p) => p.text).join("\n");

  // Products present
  const product_types: ProductType[] = [];
  for (const [pt, re] of PRODUCT_PATTERNS) {
    const hit = firstMatch(pages, re);
    if (hit) {
      product_types.push(pt);
      const p = pages.find((x) => x.page === hit.page)!;
      evidence.push({ page: hit.page, quote: quote(p.text, hit.match.index ?? 0, hit.match[0].length) });
    }
  }

  const applications = APP_PATTERNS.filter(([, re]) => re.test(all)).map(([a]) => a);

  // Spec status — "shall be <product>" / "or approved equal" / "alternate"
  let spec_status: SpecStatus = "unknown";
  const specOurs = firstMatch(pages, /(shall\s+be|specified|required)[^.]{0,80}fabric[\s-]*formed\s+concrete|fabric[\s-]*formed\s+concrete[^.]{0,40}\bshall\b/i);
  const specComp = firstMatch(pages, /(shall\s+be|specified|required)[^.]{0,80}(articulated\s+concrete\s+block|ACB|cable[\s-]*concrete|rip[\s-]?rap)|(articulated\s+concrete\s+block|cable[\s-]*concrete|rip[\s-]?rap)[^.]{0,40}\bshall\b/i);
  const veHint = firstMatch(pages, /approved\s+equal|alternate\s+(system|product)s?|value\s+engineer/i);
  if (specOurs) {
    spec_status = "direct_ours";
    const p = pages.find((x) => x.page === specOurs.page)!;
    evidence.push({ page: specOurs.page, quote: quote(p.text, specOurs.match.index ?? 0, specOurs.match[0].length) });
  } else if (specComp && !allowsEqual(pages, specComp)) {
    spec_status = "direct_competitor";
    const p = pages.find((x) => x.page === specComp.page)!;
    evidence.push({ page: specComp.page, quote: quote(p.text, specComp.match.index ?? 0, specComp.match[0].length) });
  } else if (veHint || product_types.length > 0) {
    spec_status = "value_engineer";
    if (veHint) {
      const p = pages.find((x) => x.page === veHint.page)!;
      evidence.push({ page: veHint.page, quote: quote(p.text, veHint.match.index ?? 0, veHint.match[0].length) });
    }
  }

  // Square footage — prefer SY → convert, else SF; take the largest quantity tied to armoring terms.
  let est_sq_ft: number | null = null;
  let sq_ft_basis = "not found";
  const qtyRe = /(\d{1,3}(?:,\d{3})+|\d{3,7})(?:\.\d+)?\s*(SF|S\.F\.|sq\.?\s*ft\.?|square\s+feet|SY|S\.Y\.|sq\.?\s*yd\.?|square\s+yards)/gi;
  const ARMOR = /revetment|mattress|armou?r|fabric[\s-]*formed|rip[\s-]?rap|\bACB\b|articulated|cable[\s-]*concrete|scour|lining|slope protection|toe protection/i;
  const NOT_ARMOR = /geotextile|filter fabric|turf reinforcement|silt fence|underlayment/i;
  for (const p of pages) {
    for (const m of p.text.matchAll(qtyRe)) {
      const n = Number(m[1]!.replace(/,/g, ""));
      const unit = m[2]!.toLowerCase();
      const sf = /y/.test(unit) ? n * 9 : n;
      const idx = m.index ?? 0;
      // Context = the item/sentence the quantity belongs to (back to the previous line break, period or "Item").
      const before = p.text.slice(Math.max(0, idx - 200), idx);
      const cut = Math.max(before.lastIndexOf("\n"), before.lastIndexOf(". "), before.search(/Item\s+\d+(?![\s\S]*Item\s+\d+)/));
      const afterRaw = p.text.slice(idx + m[0].length, idx + m[0].length + 140);
      const stop = afterRaw.search(/\n|\.\s|Item\s+\d+/);
      const ctx = before.slice(cut >= 0 ? cut : 0) + " " + (stop >= 0 ? afterRaw.slice(0, stop) : afterRaw);
      const relevant = ARMOR.test(ctx) && !(NOT_ARMOR.test(ctx) && !/revetment|mattress/i.test(ctx));
      if (relevant && (est_sq_ft === null || sf > est_sq_ft)) {
        est_sq_ft = sf;
        sq_ft_basis = `${m[0]} on p.${p.page}${/y/.test(unit) ? " (SY × 9)" : ""}`;
        evidence.push({ page: p.page, quote: quote(p.text, idx, m[0].length) });
      }
    }
  }

  // Bid date
  let bid_date: string | null = null;
  const bidHit = firstMatch(pages, new RegExp(`(bids?|proposals?)[^.]{0,80}(due|opening|opened|received|submitted)[^.]{0,80}?((${MONTHS})\\s+\\d{1,2},?\\s+\\d{4}|\\d{1,2}/\\d{1,2}/\\d{4})`, "i"));
  if (bidHit) {
    bid_date = parseUsDate(bidHit.match[0]);
    const p = pages.find((x) => x.page === bidHit.page)!;
    evidence.push({ page: bidHit.page, quote: quote(p.text, bidHit.match.index ?? 0, bidHit.match[0].length) });
  }

  // Engineer of record
  const eor = { firm: "", name: "", email: "", phone: "" };
  const eorHit = firstMatch(pages, /(engineer\s+of\s+record|prepared\s+by|design\s+engineer)\s*[:\-]\s*([^\n]+)/i);
  if (eorHit) {
    const p = pages.find((x) => x.page === eorHit.page)!;
    const after = p.text.slice(eorHit.match.index ?? 0, (eorHit.match.index ?? 0) + 400);
    eor.firm = eorHit.match[2]!.split(/[,;]| {2,}/)[0]!.trim();
    eor.name = after.match(/(?:P\.?E\.?[:\s]+)?([A-Z][a-z]+(?:\s[A-Z]\.)?\s[A-Z][a-zA-Z'-]+),?\s*P\.?E\.?/)?.[1] ?? "";
    eor.email = after.match(/[\w.+-]+@[\w-]+\.[\w.]+/)?.[0] ?? "";
    eor.phone = after.match(/\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}/)?.[0] ?? "";
    evidence.push({ page: eorHit.page, quote: quote(p.text, eorHit.match.index ?? 0, eorHit.match[0].length) });
  }

  const found = [spec_status !== "unknown", est_sq_ft !== null, bid_date !== null, eor.firm !== ""].filter(Boolean).length;
  return {
    product_types,
    spec_status,
    est_sq_ft,
    sq_ft_basis,
    applications,
    engineer_of_record: eor,
    bid_date,
    evidence: dedupeEvidence(evidence),
    confidence: Math.round((0.3 + found * 0.15) * 100) / 100,
  };
}

/** True if the sentence containing the match allows an "approved equal" / alternate. */
function allowsEqual(pages: Page[], hit: { page: number; match: RegExpMatchArray }): boolean {
  const text = pages.find((p) => p.page === hit.page)!.text;
  const i = hit.match.index ?? 0;
  const start = Math.max(text.lastIndexOf(".", i) + 1, 0);
  let end = text.indexOf(".", i + hit.match[0].length);
  if (end < 0) end = text.length;
  return /approved\s+equal|or\s+equal|alternate|equivalent/i.test(text.slice(start, end));
}

function dedupeEvidence(e: Evidence[]): Evidence[] {
  const seen = new Set<string>();
  return e.filter((x) => {
    const k = `${x.page}:${x.quote.slice(0, 40)}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
