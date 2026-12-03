export interface CcProject {
  sourceRef: string;
  name: string;
  city?: string | null;
  state?: string | null;
  ownerAgency?: string | null;
  bidDate?: string | null;
  designStage?: string | null;
  description?: string | null;
  url?: string | null;
}

export interface CcDocument {
  ref: string;
  filename: string;
  kind: "plans" | "specs" | "addendum" | "other";
}

export interface ConstructConnectAdapter {
  readonly mode: "mock" | "email" | "live";
  listNewProjects(since: Date): Promise<CcProject[]>;
  getProject(id: string): Promise<CcProject | null>;
  listDocuments(id: string): Promise<CcDocument[]>;
  downloadDocument(ref: string): Promise<Uint8Array>;
}
