import Link from "next/link";
import { getDb, followups, engRequests, notifications, eq, and, isNull, inArray, sql } from "@gw/db";
import { requireActor } from "@/lib/session";
import { notificationsFor } from "@/lib/queries";
import { Nav } from "@/components/shell/nav";
import { CommandMenu } from "@/components/shell/command";
import { ThemeToggle } from "@/components/theme-toggle";
import { NotificationsBell } from "@/components/shell/notifications";
import { UserMenu } from "@/components/shell/user-menu";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const a = await requireActor();
  const db = getDb();
  const [[fu], [eng], notes] = await Promise.all([
    db.select({ n: sql<number>`count(*)::int` }).from(followups).where(and(eq(followups.status, "open"), a.role === "admin" || a.role === "leadership" ? sql`true` : eq(followups.assignee, a.id!))),
    db.select({ n: sql<number>`count(*)::int` }).from(engRequests).where(inArray(engRequests.status, ["open", "in_progress"])),
    notificationsFor(a.id!),
  ]);
  const unread = notes.filter((n) => !n.readAt).length;
  const showDesign = process.env.NODE_ENV !== "production" || a.role === "admin";

  return (
    <div className="flex min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2">
        Skip to content
      </a>
      <aside className="sticky top-0 flex h-dvh w-14 shrink-0 flex-col gap-4 border-r border-border bg-surface py-3 lg:w-56">
        <Link href="/radar" className="mx-2 flex h-10 items-center rounded-md px-1.5 dark:bg-white" aria-label="Groundwork home">
          <img src="/brand/favicon.png" alt="" width={28} height={28} className="lg:hidden" />
          <img src="/brand/geoquest-logo.png" alt="GeoQuest" width={150} height={24} className="hidden lg:block" />
        </Link>
        <p className="hidden px-4 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted lg:block">Groundwork</p>
        <Nav counts={{ followups: fu?.n ?? 0, engineering: eng?.n ?? 0 }} showDesign={showDesign} />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-surface/95 px-4 backdrop-blur lg:px-6">
          <CommandMenu />
          <div className="ml-auto flex items-center gap-1">
            <ThemeToggle />
            <NotificationsBell items={notes.map((n) => ({ id: n.id, title: n.title, body: n.body, href: n.href, kind: n.kind, read: !!n.readAt, at: n.createdAt.toISOString() }))} unread={unread} />
            <UserMenu name={a.name} role={a.role} email={a.email ?? ""} />
          </div>
        </header>
        <main id="main" className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 lg:px-6">
          {children}
        </main>
      </div>
    </div>
  );
}
