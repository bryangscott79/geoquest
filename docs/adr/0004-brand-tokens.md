# ADR 0004 — Brand tokens from geoquest-group.com

**Status:** Accepted · 2026-12-03 (pending confirmation by GeoQuest marketing, open question #8)

## Context
The architecture doc ships brand-neutral placeholder tokens and says to swap in GeoQuest/Vinci values when available. The public site (geoquest-group.com) exposes them in its theme CSS.

## Decision
Token values pulled from the live site:
- Navy `#031247` (body text / dark surfaces), GeoQuest blue `#004489` (headings, primary), VINCI red `#E20025` (logo, accent), sky `#0098DB` (secondary/info), warm greys `#E7E4E2` / `#F2F1F0`.
- Primary actions use GeoQuest blue. **Red is the accent** (focus ring, urgency dot, primary-CTA highlight) — used sparingly, as the doc's "signal" colour.
- Because red is the accent, **danger uses a distinct oxblood** (darker, desaturated red) and every negative/urgent state carries text and an icon — never colour alone.
- Type: the site uses the proprietary **Vinci Sans** (licensed, not redistributable) for headings and Arial for body. Groundwork uses **Inter** as the stand-in through `--font-sans`; dropping in Vinci Sans later is a one-token change once licensed.
- Logo: the site's `geoquest-logo` asset, used unmodified in the app header, emails and the PDS.

Components reference role tokens only; changing brand values never touches components. A contrast unit test checks every role pair against WCAG 2.2 AA.

## Consequences
- The app looks like GeoQuest's product today without waiting on a brand pack.
- When marketing supplies official values, only `packages/ui/tokens.css` (and the inlined email constants in `packages/services/src/emails.ts`) change.
