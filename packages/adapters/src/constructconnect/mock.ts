import { FEED_FIXTURES, PLAN_FIXTURES, renderPlanPdf, type PlanFixture } from "../fixtures/plans";
import type { ConstructConnectAdapter, CcProject } from "./interface";

const toProject = (f: PlanFixture): CcProject => ({
  sourceRef: f.sourceRef,
  name: f.name,
  city: f.city,
  state: f.state,
  ownerAgency: f.ownerAgency,
  bidDate: f.bidDate,
  designStage: f.designStage,
  description: f.description,
  url: `https://app.constructconnect.com/project/${f.sourceRef}`,
});

/** Mock feed: the seeded plan sets plus two new projects that appear on first poll. */
export function createMockConstructConnect(): ConstructConnectAdapter {
  const all = [...PLAN_FIXTURES, ...FEED_FIXTURES];
  const byRef = new Map(all.map((f) => [f.sourceRef, f]));
  return {
    mode: "mock",
    async listNewProjects() {
      return all.map(toProject);
    },
    async getProject(id) {
      const f = byRef.get(id);
      return f ? toProject(f) : null;
    },
    async listDocuments(id) {
      const f = byRef.get(id);
      return f ? [{ ref: `${id}/plans`, filename: f.filename, kind: "plans" as const }] : [];
    },
    async downloadDocument(ref) {
      const f = byRef.get(ref.split("/")[0]!);
      if (!f) throw new Error(`Unknown document ${ref}`);
      return renderPlanPdf(f);
    },
  };
}
