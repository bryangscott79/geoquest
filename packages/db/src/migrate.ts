import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { databaseUrl } from "./client";

const here = path.dirname(fileURLToPath(import.meta.url));

async function main() {
  const sql = postgres(databaseUrl(), { max: 1, onnotice: () => {} });
  await sql`CREATE EXTENSION IF NOT EXISTS pg_trgm`;
  await sql`CREATE EXTENSION IF NOT EXISTS pgcrypto`;
  await migrate(drizzle(sql), { migrationsFolder: path.join(here, "../migrations") });
  console.log("✓ migrations applied");
  await sql.end();
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
