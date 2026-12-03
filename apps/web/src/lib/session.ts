import "server-only";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { cache } from "react";
import { makeCtx, type Actor, type Ctx } from "@gw/services";
import { auth } from "@/auth";
import type { Role } from "@/auth.config";

export const getActor = cache(async (): Promise<Actor | null> => {
  const s = await auth();
  const u = s?.user as { id?: string; name?: string | null; email?: string | null; role?: Role } | undefined;
  if (!u?.id || !u.role) return null;
  return { id: u.id, name: u.name ?? u.email ?? "User", email: u.email ?? undefined, role: u.role };
});

export async function requireActor(roles?: Role[]): Promise<Actor> {
  const a = await getActor();
  if (!a) redirect("/login");
  if (roles && a.role !== "admin" && !roles.includes(a.role as Role)) redirect("/radar?denied=1");
  return a;
}

export async function ctxFor(actor: Actor): Promise<Ctx> {
  const h = await headers();
  return makeCtx(actor, { ip: h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null });
}

/** Role helpers (RBAC). Plant viewers are read-only on production; leadership read-mostly. */
export const can = {
  edit: (a: Actor) => ["admin", "sales", "leadership"].includes(a.role),
  engineer: (a: Actor) => ["admin", "engineering"].includes(a.role),
  admin: (a: Actor) => a.role === "admin",
  production: (a: Actor) => ["admin", "plant_viewer", "sales"].includes(a.role),
  send: (a: Actor) => ["admin", "sales", "leadership"].includes(a.role),
};
