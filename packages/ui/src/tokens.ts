/**
 * Groundwork design tokens — themed to the GeoQuest brand (geoquest-group.com):
 *   navy  #031247 · blue #004489 · VINCI red #E20025 · sky #0098DB · warm greys.
 * Single source of truth. `pnpm --filter @gw/ui tokens` regenerates tokens.css.
 * Components use ROLE tokens only (never raw palette values).
 */

export const palette = {
  // Neutrals — "concrete" (warm greys from the GeoQuest site)
  "concrete-0": "#FFFFFF",
  "concrete-50": "#F7F6F4",
  "concrete-100": "#EFEEEB",
  "concrete-200": "#E2E0DC",
  "concrete-300": "#C8C5C0",
  "concrete-500": "#6E6B66",
  "concrete-700": "#44423E",
  "concrete-900": "#1D1F24",

  // Primary — GeoQuest blue → navy
  "gq-blue-50": "#EEF4FA",
  "gq-blue-100": "#D7E5F3",
  "gq-blue-200": "#B0CAE5",
  "gq-blue-300": "#80A9D3",
  "gq-blue-500": "#1F5FA0",
  "gq-blue-600": "#004489", // brand
  "gq-blue-700": "#003670",
  "gq-navy-800": "#0B215C",
  "gq-navy-900": "#031247", // brand

  // Sky — data / info / focus
  "gq-sky-50": "#E6F5FC",
  "gq-sky-300": "#6CC4EC",
  "gq-sky-500": "#0098DB", // brand
  "gq-sky-700": "#006A9A",

  // Signal — VINCI red (urgency, brand accent; never a full-surface fill)
  "gq-red-500": "#E20025", // brand
  "gq-red-600": "#C0001F",

  // Semantic
  "success-50": "#E8F4EC",
  "success-500": "#1E7A46",
  "warning-50": "#FBF2DF",
  "warning-500": "#8F5B00",
  "danger-50": "#F8EAEA",
  "danger-500": "#9D1B1B", // oxblood — distinct from the brand red, always paired with text + icon
} as const;

export type PaletteKey = keyof typeof palette;

type RoleMap = Record<string, string>;

export const lightRoles: RoleMap = {
  "--bg": palette["concrete-50"],
  "--surface": palette["concrete-0"],
  "--surface-sunk": palette["concrete-100"],
  "--surface-raised": palette["concrete-0"],
  "--border": palette["concrete-200"],
  "--border-strong": palette["concrete-300"],
  "--text": palette["concrete-900"],
  "--text-muted": palette["concrete-500"],
  "--text-inverse": "#FFFFFF",
  "--primary": palette["gq-blue-600"],
  "--primary-hover": palette["gq-blue-700"],
  "--primary-fg": "#FFFFFF",
  "--primary-soft": palette["gq-blue-50"],
  "--primary-soft-fg": palette["gq-blue-700"],
  "--brand-navy": palette["gq-navy-900"],
  "--accent": palette["gq-red-500"],
  "--accent-hover": palette["gq-red-600"],
  "--accent-fg": "#FFFFFF",
  "--focus-ring": palette["gq-sky-500"],
  "--link": palette["gq-blue-600"],
  // Status pairs (bg / fg)
  "--chasing-bg": palette["gq-blue-100"],
  "--chasing-fg": palette["gq-blue-700"],
  "--quoting-bg": palette["warning-50"],
  "--quoting-fg": palette["warning-500"],
  "--delivery-bg": palette["success-50"],
  "--delivery-fg": palette["success-500"],
  "--done-bg": palette["concrete-100"],
  "--done-fg": palette["concrete-700"],
  "--negative-bg": palette["danger-50"],
  "--negative-fg": palette["danger-500"],
  "--info-bg": palette["gq-sky-50"],
  "--info-fg": palette["gq-sky-700"],
  "--success": palette["success-500"],
  "--warning": palette["warning-500"],
  "--danger": palette["danger-500"],
  "--urgent": palette["gq-red-500"],
  // Data viz categorical (validated with the dataviz validator; light surface)
  "--series-1": "#257DE0",
  "--series-2": "#F47230",
  "--series-3": "#00B894",
  "--series-4": "#F2A600",
  "--series-5": "#EE7FAC",
  "--series-6": "#6A4CE2",
  "--grid": palette["concrete-200"],
};

export const darkRoles: RoleMap = {
  "--bg": "#0F1218",
  "--surface": "#171B23",
  "--surface-sunk": "#0B0E13",
  "--surface-raised": "#1E232D",
  "--border": "#2A303B",
  "--border-strong": "#3A4250",
  "--text": "#ECEDEF",
  "--text-muted": "#9CA1AB",
  "--text-inverse": "#0F1218",
  "--primary": palette["gq-blue-300"],
  "--primary-hover": palette["gq-blue-200"],
  "--primary-fg": palette["gq-navy-900"],
  "--primary-soft": "#16284A",
  "--primary-soft-fg": palette["gq-blue-200"],
  "--brand-navy": "#0B1A45",
  "--accent": "#FF4D63",
  "--accent-hover": "#FF6B7E",
  "--accent-fg": "#1A0005",
  "--focus-ring": palette["gq-sky-300"],
  "--link": palette["gq-blue-300"],
  "--chasing-bg": "#16284A",
  "--chasing-fg": palette["gq-blue-200"],
  "--quoting-bg": "#33270F",
  "--quoting-fg": "#F0C36A",
  "--delivery-bg": "#11301F",
  "--delivery-fg": "#7FD3A0",
  "--done-bg": "#232832",
  "--done-fg": "#BFC3CA",
  "--negative-bg": "#3A1518",
  "--negative-fg": "#F2A3A3",
  "--info-bg": "#0D2B3A",
  "--info-fg": palette["gq-sky-300"],
  "--success": "#7FD3A0",
  "--warning": "#F0C36A",
  "--danger": "#F2A3A3",
  "--urgent": "#FF4D63",
  "--series-1": "#338CED",
  "--series-2": "#E76624",
  "--series-3": "#00A888",
  "--series-4": "#D28E05",
  "--series-5": "#E24D8B",
  "--series-6": "#9887EF",
  "--grid": "#2A303B",
};

export const scale = {
  "--font-sans": '"Inter Variable", "Inter", Arial, Helvetica, sans-serif /* swap to "Vinci Sans" once licensed */',
  "--font-display": '"Inter Variable", "Inter", Arial, Helvetica, sans-serif',
  "--font-mono": '"JetBrains Mono Variable", "JetBrains Mono", ui-monospace, monospace',
  "--text-xs": "12px",
  "--text-sm": "13px",
  "--text-base": "14px",
  "--text-md": "16px",
  "--text-lg": "18px",
  "--text-xl": "22px",
  "--text-2xl": "28px",
  "--text-3xl": "36px",
  "--leading-tight": "1.2",
  "--leading-normal": "1.5",
  "--weight-regular": "400",
  "--weight-medium": "500",
  "--weight-semibold": "600",
  "--space-1": "4px",
  "--space-2": "8px",
  "--space-3": "12px",
  "--space-4": "16px",
  "--space-5": "20px",
  "--space-6": "24px",
  "--space-8": "32px",
  "--space-10": "40px",
  "--space-12": "48px",
  "--radius-sm": "4px",
  "--radius-md": "6px",
  "--radius-lg": "10px",
  "--radius-pill": "999px",
  "--shadow-1": "0 1px 2px rgb(3 18 71 / .06), 0 1px 1px rgb(3 18 71 / .04)",
  "--shadow-2": "0 4px 12px rgb(3 18 71 / .08)",
  "--shadow-3": "0 12px 32px rgb(3 18 71 / .16)",
  "--row-h-compact": "32px",
  "--row-h-default": "40px",
  "--control-h": "36px",
  "--ease": "cubic-bezier(.2,0,0,1)",
  "--dur-fast": "120ms",
  "--dur": "200ms",
} as const;

/** Role pairs that must meet WCAG 2.2 AA (4.5:1 text, 3:1 non-text). Checked by the contrast test. */
export const CONTRAST_PAIRS: Array<{ fg: string; bg: string; min: number; label: string }> = [
  { fg: "--text", bg: "--bg", min: 4.5, label: "body text on page" },
  { fg: "--text", bg: "--surface", min: 4.5, label: "body text on surface" },
  { fg: "--text", bg: "--surface-sunk", min: 4.5, label: "body text on sunk" },
  { fg: "--text-muted", bg: "--surface", min: 4.5, label: "muted text on surface" },
  { fg: "--text-muted", bg: "--bg", min: 4.5, label: "muted text on page" },
  { fg: "--primary-fg", bg: "--primary", min: 4.5, label: "primary button" },
  { fg: "--primary-fg", bg: "--primary-hover", min: 4.5, label: "primary button hover" },
  { fg: "--primary-soft-fg", bg: "--primary-soft", min: 4.5, label: "soft primary" },
  { fg: "--accent-fg", bg: "--accent", min: 4.5, label: "accent button" },
  { fg: "--link", bg: "--surface", min: 4.5, label: "link on surface" },
  { fg: "--chasing-fg", bg: "--chasing-bg", min: 4.5, label: "chip: chasing" },
  { fg: "--quoting-fg", bg: "--quoting-bg", min: 4.5, label: "chip: quoting" },
  { fg: "--delivery-fg", bg: "--delivery-bg", min: 4.5, label: "chip: delivery" },
  { fg: "--done-fg", bg: "--done-bg", min: 4.5, label: "chip: done" },
  { fg: "--negative-fg", bg: "--negative-bg", min: 4.5, label: "chip: negative" },
  { fg: "--info-fg", bg: "--info-bg", min: 4.5, label: "chip: info" },
  { fg: "--danger", bg: "--surface", min: 4.5, label: "danger text" },
  { fg: "--success", bg: "--surface", min: 4.5, label: "success text" },
  { fg: "--warning", bg: "--surface", min: 4.5, label: "warning text" },
  { fg: "--focus-ring", bg: "--surface", min: 3, label: "focus ring (non-text)" },
  { fg: "--urgent", bg: "--surface", min: 3, label: "urgency dot (non-text)" },
  { fg: "--border-strong", bg: "--surface", min: 1.3, label: "input border (decorative; text label carries meaning)" },
];

// ── WCAG contrast ────────────────────────────────────────────────
function lum(hex: string): number {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

export function contrast(a: string, b: string): number {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x! + 0.05) / (y! + 0.05);
}

export function buildTokensCss(): string {
  const block = (sel: string, map: Record<string, string>) => `${sel} {\n${Object.entries(map).map(([k, v]) => `  ${k}: ${v};`).join("\n")}\n}`;
  const pal = Object.fromEntries(Object.entries(palette).map(([k, v]) => [`--${k}`, v]));
  return [
    "/* GENERATED by packages/ui/scripts/build-tokens.ts from src/tokens.ts — do not edit by hand. */",
    block(":root", { ...pal, ...scale, ...lightRoles, "color-scheme": "light" }),
    block(':root[data-theme="dark"]', { ...darkRoles, "color-scheme": "dark" }),
    `@media (prefers-color-scheme: dark) {\n${block(':root:not([data-theme="light"])', { ...darkRoles, "color-scheme": "dark" }).replace(/^/gm, "  ")}\n}`,
    "",
  ].join("\n\n");
}
