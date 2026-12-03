import { makeCtx } from "./context";
import { JOBS, registerInline, type JobName } from "./jobs";
import { ensureProjectFolder, rescore } from "./projects";
import { ingestConstructConnect, scanDocument } from "./intel";
import { sweepFollowups, wakeSnoozed } from "./followups";
import { sendDailyDigest } from "./digest";
import { pullSalesforce } from "./sync";

/** One table of job handlers, shared by the worker (pg-boss) and inline mode. */
export const HANDLERS: Record<JobName, (data: Record<string, unknown>) => Promise<unknown>> = {
  [JOBS.ingestPoll]: async () => ingestConstructConnect(makeCtx()),
  [JOBS.scanDocument]: async (d) => scanDocument(makeCtx(), String(d.documentId)),
  [JOBS.rescore]: async (d) => rescore(makeCtx(), String(d.projectId)),
  [JOBS.followupSweep]: async () => {
    const ctx = makeCtx();
    await wakeSnoozed(ctx);
    return sweepFollowups(ctx);
  },
  [JOBS.digest]: async () => sendDailyDigest(makeCtx()),
  [JOBS.sfPull]: async () => pullSalesforce(makeCtx()),
  [JOBS.ensureFolder]: async (d) => ensureProjectFolder(makeCtx(), String(d.projectId)),
};

for (const [name, fn] of Object.entries(HANDLERS)) registerInline(name as JobName, fn);
