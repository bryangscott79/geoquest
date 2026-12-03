import { activities, contacts, organizations, projectContacts, projects, users, eq, and, gte, inArray, sql } from "@gw/db";
import { daysUntil, type ScoreFactor } from "@gw/core";
import { audit, notify, type Ctx } from "./context";
import { digestHtml, type DigestItem } from "./emails";
import { appUrl } from "./followups";

/** Qualified opportunities surfaced since `since` (default 24h), optionally for one owner. */
export async function digestItems(ctx: Ctx, opts: { since?: Date; userId?: string | null } = {}): Promise<DigestItem[]> {
  const since = opts.since ?? new Date(ctx.now().getTime() - 24 * 3600_000);
  const rows = await ctx.db
    .select()
    .from(projects)
    .where(
      and(
        inArray(projects.stage, ["DISCOVERED", "QUALIFIED"]),
        gte(projects.updatedAt, since),
        sql`(${projects.qualification} ->> 'qualified')::boolean = true`,
        opts.userId ? eq(projects.assignedTo, opts.userId) : sql`true`,
      ),
    )
    .orderBy(sql`${projects.score} DESC NULLS LAST`);
  const ids = rows.map((r) => r.id);
  const eors = ids.length
    ? await ctx.db
        .select({ projectId: projectContacts.projectId, name: contacts.name, firm: organizations.name })
        .from(projectContacts)
        .innerJoin(contacts, eq(projectContacts.contactId, contacts.id))
        .leftJoin(organizations, eq(contacts.orgId, organizations.id))
        .where(and(inArray(projectContacts.projectId, ids), eq(projectContacts.relation, "eor")))
    : [];
  return rows.map((p) => {
    const q = (p.qualification ?? {}) as { reasons?: string[]; valueUsd?: number | null; tier?: string };
    const top = ((p.scoreBreakdown ?? []) as ScoreFactor[]).slice().sort((a, b) => b.points / b.max - a.points / a.max)[0];
    const eor = eors.find((e) => e.projectId === p.id);
    return {
      id: p.id,
      name: p.name,
      location: [p.city, p.state].filter(Boolean).join(", ") || "Location TBD",
      bidDate: p.bidDate,
      daysToBid: daysUntil(p.bidDate, ctx.now()),
      specStatus: p.specStatus,
      sqFt: p.estSqFt,
      valueUsd: q.valueUsd ?? p.estValueUsd,
      engineer: eor ? [eor.firm, eor.name].filter(Boolean).join(" — ") : null,
      score: p.score,
      why: [q.reasons?.[0], top ? `${top.label}: ${top.detail}` : null].filter(Boolean).join(" · "),
      url: `${appUrl()}/projects/${p.id}?tab=evidence`,
      tier: q.tier ?? "unknown",
    };
  });
}

/** 7:00 AM digest: email + in-app inbox, per sales/leadership user. */
export async function sendDailyDigest(ctx: Ctx) {
  const recipients = await ctx.db.select().from(users).where(and(eq(users.active, true), inArray(users.role, ["sales", "leadership", "admin"])));
  const date = ctx.now().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: process.env.TZ ?? "America/New_York" });
  let sent = 0;
  for (const u of recipients) {
    // Sales see their own; leadership/admin see everything.
    const items = await digestItems(ctx, { userId: u.role === "sales" ? u.id : null });
    if (!items.length) continue;
    const html = digestHtml({ recipientName: u.name, date, items, appUrl: appUrl() });
    await ctx.adapters.mail.sendMail({ to: [u.email], subject: `${items.length} new qualified ${items.length === 1 ? "opportunity" : "opportunities"} — ${date}`, html });
    await notify(ctx, [u.id], { kind: "digest", title: `Daily digest: ${items.length} new qualified`, body: items.map((i) => i.name).slice(0, 3).join(" · "), href: "/radar" });
    sent++;
  }
  await audit(ctx, "digest.send", "digest", null, { recipients: sent, mode: ctx.adapters.mail.mode });
  return { sent };
}

export async function recentActivity(ctx: Ctx, limit = 20) {
  return ctx.db
    .select({ a: activities, projectName: projects.name, actorName: users.name })
    .from(activities)
    .innerJoin(projects, eq(activities.projectId, projects.id))
    .leftJoin(users, eq(activities.actorId, users.id))
    .orderBy(sql`${activities.createdAt} DESC`)
    .limit(limit);
}
