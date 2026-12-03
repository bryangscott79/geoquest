import PgBoss from "pg-boss";
import { databaseUrl } from "@gw/db";

/** Queue names. The worker registers a handler per queue. */
export const JOBS = {
  ingestPoll: "ingest.constructconnect",
  scanDocument: "docintel.scan",
  rescore: "rules.rescore",
  followupSweep: "followups.sweep",
  digest: "digest.send",
  sfPull: "sync.salesforce.pull",
  ensureFolder: "files.ensure-folder",
} as const;

export type JobName = (typeof JOBS)[keyof typeof JOBS];

const g = globalThis as unknown as { __gwBoss?: Promise<PgBoss> };

export function getBoss(): Promise<PgBoss> {
  if (!g.__gwBoss) {
    g.__gwBoss = (async () => {
      const boss = new PgBoss({ connectionString: databaseUrl(), schema: "pgboss" });
      boss.on("error", (e: Error) => console.error(JSON.stringify({ level: "error", msg: "pg-boss", error: e.message })));
      await boss.start();
      for (const q of Object.values(JOBS)) await boss.createQueue(q).catch(() => {});
      return boss;
    })();
  }
  return g.__gwBoss;
}

type InlineHandler = (data: Record<string, unknown>) => Promise<unknown>;
const inlineHandlers = new Map<string, InlineHandler>();

/** Used when JOBS_INLINE=1 (single-process dev, fire-and-forget) or JOBS_INLINE=sync (serverless, awaited). */
export function registerInline(name: JobName, fn: InlineHandler) {
  inlineHandlers.set(name, fn);
}

export async function enqueue(name: JobName, data: Record<string, unknown> = {}, opts: { singletonKey?: string; startAfter?: number } = {}) {
  if (process.env.JOBS_INLINE === "none") return null; // seed/scripts drive work themselves
  if (process.env.JOBS_INLINE === "sync") {
    // Serverless (Vercel): no long-lived worker, and work after the response may be frozen — run to completion.
    const fn = inlineHandlers.get(name);
    if (fn) {
      try {
        await fn(data);
      } catch (e) {
        console.error(JSON.stringify({ level: "error", msg: `inline job ${name} failed`, error: (e as Error).message }));
      }
      return null;
    }
  }
  if (process.env.JOBS_INLINE === "1") {
    const fn = inlineHandlers.get(name);
    if (fn) {
      // Fire-and-forget so request handlers return immediately; errors are logged.
      void fn(data).catch((e) => console.error(JSON.stringify({ level: "error", msg: `inline job ${name} failed`, error: (e as Error).message })));
      return null;
    }
  }
  const boss = await getBoss();
  return boss.send(name, data, { retryLimit: 3, retryBackoff: true, ...opts });
}

export async function stopBoss() {
  if (!g.__gwBoss) return;
  const boss = await g.__gwBoss;
  await boss.stop({ graceful: true, timeout: 5000 }).catch(() => {});
  g.__gwBoss = undefined;
}
