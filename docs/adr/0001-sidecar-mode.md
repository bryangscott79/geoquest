# ADR 0001 — Phase 1 runs in "sidecar mode" next to Salesforce

**Status:** Accepted · 2026-12-03

## Context
GeoQuest runs Salesforce as its system of record, administered under GeoQuest/Vinci IT. Deep Salesforce changes need IT approval that may take weeks [C]. The client wants value fast and wants to "skirt it for a while" [C]. The previous vendor failed by forcing the client into his product [C].

## Decision
Groundwork is the working layer; Salesforce stays the record of truth for Accounts, Opportunities and Quotes.
- Groundwork owns scan results, scores, evidence, follow-ups and lifecycle detail.
- Outbound Salesforce changes go to a **sync queue** and are pushed only when a user approves them (Phase 1 rule: no Salesforce write without a human click).
- Three adapter modes: `mock` (dev), `report` (scheduled report CSV in, sync queue entered by hand out), `live` (Connected App, JWT bearer). Switching modes is a flag plus credentials.
- Conflicts: last-writer-wins, every change in `audit_log`.

## Consequences
- Useful on day one with zero Salesforce access.
- Some double entry until API access lands (sync queue makes it a checklist rather than re-keying).
- Bi-directional sync and writing directly into the inquiry/engineering queues are Phase 2.
