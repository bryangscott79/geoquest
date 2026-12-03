import "./env";
import { HANDLERS, JOBS, stopBoss, type JobName } from "@gw/services";
import { closeDb } from "@gw/db";

/**
 * Run one job handler once, in-process, then exit.
 *   pnpm --filter @gw/worker run-job followups.sweep
 *   pnpm --filter @gw/worker run-job docintel.scan documentId=<uuid>
 */
async function main() {
  const [name, ...rest] = process.argv.slice(2);
  const names = Object.values(JOBS) as string[];
  if (!name || !names.includes(name)) {
    console.error(`Usage: run-job <${names.join("|")}> [key=value ...]`);
    process.exit(2);
  }
  const data = Object.fromEntries(rest.map((kv) => kv.split("=", 2) as [string, string]));
  // Follow-on jobs (e.g. scans after an ingest) go to the queue for the running worker.
  const started = Date.now();
  const result = await HANDLERS[name as JobName](data);
  console.log(JSON.stringify({ job: name, ms: Date.now() - started, result }, null, 2));
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await stopBoss();
    await closeDb();
  });
