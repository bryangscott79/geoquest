import type { MailAdapter } from "../mail/interface";
import type { ConstructConnectAdapter, CcProject } from "./interface";
import { parseUsDate } from "@gw/core";

/**
 * Fallback: parse ConstructConnect saved-search alert emails from a shared mailbox.
 * Documents still arrive by manual upload (or a link the rep follows).
 *
 * Alert blocks look like:
 *   Project: <name>
 *   Location: <City>, <ST>
 *   Bid Date: <date>
 *   Owner: <agency>
 *   Project ID: <id>
 *   Stage: <stage>
 */
export function parseAlertEmail(body: string): CcProject[] {
  const blocks = body.split(/\n\s*(?=Project:)/i).filter((b) => /Project:/i.test(b));
  const field = (b: string, name: string) => b.match(new RegExp(`^\\s*${name}\\s*:\\s*(.+)$`, "im"))?.[1]?.trim() ?? null;
  return blocks
    .map((b) => {
      const loc = field(b, "Location");
      const [city, state] = loc ? loc.split(/,\s*/) : [null, null];
      const id = field(b, "Project ID");
      return {
        sourceRef: id ?? "",
        name: field(b, "Project") ?? "",
        city: city ?? null,
        state: state?.slice(0, 2).toUpperCase() ?? null,
        ownerAgency: field(b, "Owner"),
        bidDate: field(b, "Bid Date") ? parseUsDate(field(b, "Bid Date")!) : null,
        designStage: field(b, "Stage"),
        url: field(b, "Link"),
      } satisfies CcProject;
    })
    .filter((p) => p.name && p.sourceRef);
}

export function createEmailConstructConnect(mail: MailAdapter, opts: { fromContains?: string } = {}): ConstructConnectAdapter {
  const seen = new Map<string, CcProject>();
  return {
    mode: "email",
    async listNewProjects(since) {
      const msgs = await mail.listInbox({ fromContains: opts.fromContains ?? "constructconnect", since });
      const out: CcProject[] = [];
      for (const m of msgs) for (const p of parseAlertEmail(m.bodyText)) { seen.set(p.sourceRef, p); out.push(p); }
      return out;
    },
    async getProject(id) { return seen.get(id) ?? null; },
    async listDocuments() { return []; },
    async downloadDocument() { throw new Error("Email mode has no document download — upload the plan set manually."); },
  };
}
