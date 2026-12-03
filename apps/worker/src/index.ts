import "./env";
import pino from "pino";
import { getBoss, stopBoss, HANDLERS, JOBS, type JobName } from "@gw/services";
import { closeDb } from "@gw/db";

const log = pino({ base: { svc: "worker" }, level: process.env.LOG_LEVEL ?? "info" });

const SCHEDULES: Array<{ name: JobName; cron: string }> = [
  { name: JOBS.followupSweep, cron: "5 * * * *" },
  { name: JOBS.digest, cron: process.env.DIGEST_CRON?.replace(/^"|"$/g, "") || "0 7 * * 1-5" },
  { name: JOBS.ingestPoll, cron: "*/30 * * * *" },
  { name: JOBS.sfPull, cron: "15 2 * * *" },
];

async function main() {
  const boss = await getBoss();
  const tz = process.env.TZ || "America/New_York";

  for (const name of Object.values(JOBS) as JobName[]) {
    await boss.work<Record<string, unknown>>(name, { batchSize: 1 }, async ([job]) => {
      if (!job) return;
      const started = Date.now();
      log.info({ job: name, id: job.id }, "job started");
      try {
        const result = await HANDLERS[name](job.data ?? {});
        log.info({ job: name, id: job.id, ms: Date.now() - started, result: summarize(result) }, "job done");
        return result as object;
      } catch (e) {
        log.error({ job: name, id: job.id, ms: Date.now() - started, err: (e as Error).message }, "job failed");
        throw e;
      }
    });
  }

  for (const s of SCHEDULES) {
    await boss.schedule(s.name, s.cron, {}, { tz });
    log.info({ job: s.name, cron: s.cron, tz }, "scheduled");
  }
  log.info({ queues: Object.values(JOBS) }, "worker ready");
}

function summarize(r: unknown): unknown {
  if (Array.isArray(r)) return { count: r.length };
  if (r && typeof r === "object") {
    const s = JSON.stringify(r);
    return s.length > 500 ? `${s.slice(0, 500)}…` : r;
  }
  return r;
}

let stopping = false;
async function shutdown(signal: string) {
  if (stopping) return;
  stopping = true;
  log.info({ signal }, "shutting down");
  await stopBoss();
  await closeDb();
  process.exit(0);
}
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));

main().catch((e) => {
  log.fatal({ err: (e as Error).message }, "worker failed to start");
  process.exit(1);
});
