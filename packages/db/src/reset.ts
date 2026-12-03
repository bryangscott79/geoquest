import postgres from "postgres";
import { databaseUrl } from "./client";

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("Refusing to reset in production");
  const sql = postgres(databaseUrl(), { max: 1, onnotice: () => {} });
  await sql`DROP SCHEMA IF EXISTS public CASCADE`;
  await sql`DROP SCHEMA IF EXISTS drizzle CASCADE`;
  await sql`DROP SCHEMA IF EXISTS pgboss CASCADE`;
  await sql`CREATE SCHEMA public`;
  console.log("✓ database reset");
  await sql.end();
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
