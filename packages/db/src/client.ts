import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export type Db = PostgresJsDatabase<typeof schema>;

const g = globalThis as unknown as { __gwSql?: postgres.Sql; __gwDb?: Db };

export function databaseUrl(): string {
  return process.env.DATABASE_URL ?? "postgres://groundwork:groundwork@localhost:5432/groundwork";
}

/** Singleton (survives Next.js dev hot reload). */
export function getDb(): Db {
  if (!g.__gwDb) {
    const url = databaseUrl();
    // Serverless (Vercel + Neon/Supabase poolers): small pool, no prepared statements through PgBouncer.
    const pooled = /pooler|pgbouncer|-pooler\./.test(url) || process.env.DB_PREPARE === "false";
    g.__gwSql = postgres(url, {
      max: Number(process.env.DB_POOL_MAX ?? (process.env.VERCEL ? 3 : 10)),
      prepare: !pooled,
      idle_timeout: process.env.VERCEL ? 20 : undefined,
      onnotice: () => {},
    });
    g.__gwDb = drizzle(g.__gwSql, { schema });
  }
  return g.__gwDb;
}

export async function closeDb() {
  await g.__gwSql?.end({ timeout: 5 });
  g.__gwSql = undefined;
  g.__gwDb = undefined;
}
