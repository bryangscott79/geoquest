import { getDb, type Db, auditLog, notifications, integrationRuns, settings, eq } from "@gw/db";
import { getAdapters, type Adapters } from "@gw/adapters";

export interface Actor {
  id: string | null;
  name: string;
  role: "admin" | "sales" | "engineering" | "leadership" | "plant_viewer" | "system";
  email?: string;
}

export const SYSTEM: Actor = { id: null, name: "Groundwork", role: "system" };

export interface Ctx {
  db: Db;
  adapters: Adapters;
  actor: Actor;
  now: () => Date;
  ip?: string | null;
  log: (msg: string, extra?: Record<string, unknown>) => void;
}

export function makeCtx(actor: Actor = SYSTEM, overrides: Partial<Ctx> = {}): Ctx {
  const log = overrides.log ?? ((msg: string, extra?: Record<string, unknown>) => console.log(JSON.stringify({ level: "info", msg, ...extra })));
  return {
    db: getDb(),
    adapters: getAdapters((m) => log(m)),
    actor,
    now: () => new Date(),
    log,
    ...overrides,
  };
}

/** Every write and every outbound send lands in audit_log. */
export async function audit(ctx: Ctx, action: string, entity: string, entityId: string | null, diff?: unknown) {
  await ctx.db.insert(auditLog).values({
    actor: ctx.actor.id ? `${ctx.actor.name} <${ctx.actor.id}>` : ctx.actor.name,
    action,
    entity,
    entityId,
    diff: diff === undefined ? null : (diff as object),
    ip: ctx.ip ?? null,
  });
}

export async function notify(
  ctx: Ctx,
  userIds: Array<string | null | undefined>,
  n: { kind: string; title: string; body?: string; href?: string; payload?: unknown },
) {
  const ids = [...new Set(userIds.filter((x): x is string => !!x))];
  if (!ids.length) return;
  await ctx.db.insert(notifications).values(
    ids.map((userId) => ({ userId, kind: n.kind, title: n.title, body: n.body ?? null, href: n.href ?? null, payload: (n.payload ?? null) as object | null })),
  );
}

export async function getSetting<T>(ctx: Ctx, key: string, fallback: T): Promise<T> {
  const row = await ctx.db.query.settings.findFirst({ where: eq(settings.key, key) });
  return (row?.value as T) ?? fallback;
}

export async function setSetting(ctx: Ctx, key: string, value: unknown) {
  await ctx.db
    .insert(settings)
    .values({ key, value: value as object, updatedBy: ctx.actor.id })
    .onConflictDoUpdate({ target: settings.key, set: { value: value as object, updatedBy: ctx.actor.id, updatedAt: new Date() } });
  await audit(ctx, "settings.update", "settings", key, value);
}

/** Wrap an adapter run so the status page can show last run, counts and errors. */
export async function withRun<T>(
  ctx: Ctx,
  adapter: string,
  mode: string,
  direction: "in" | "out",
  fn: (counts: Record<string, number>) => Promise<T>,
): Promise<T> {
  const [run] = await ctx.db.insert(integrationRuns).values({ adapter, mode, direction }).returning();
  const counts: Record<string, number> = {};
  try {
    const out = await fn(counts);
    await ctx.db.update(integrationRuns).set({ status: "ok", finishedAt: new Date(), counts }).where(eq(integrationRuns.id, run!.id));
    return out;
  } catch (e) {
    await ctx.db
      .update(integrationRuns)
      .set({ status: "error", finishedAt: new Date(), counts, error: (e as Error).message.slice(0, 2000) })
      .where(eq(integrationRuns.id, run!.id));
    throw e;
  }
}

export class UserError extends Error {
  constructor(message: string, public reasons: string[] = []) {
    super(message);
  }
}
