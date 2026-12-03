"use client";
import Link from "next/link";
import { Bell, CheckCheck } from "lucide-react";
import { Popover, PopoverTrigger, PopoverContent, Button, fmtRelative } from "@gw/ui";
import { markAllRead } from "@/app/actions";

type N = { id: string; title: string; body: string | null; href: string | null; kind: string; read: boolean; at: string };

export function NotificationsBell({ items, unread }: { items: N[]; unread: number }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className="relative grid size-9 place-items-center rounded-md text-fg hover:bg-surface-sunk" aria-label={`Notifications${unread ? ` (${unread} unread)` : ""}`}>
          <Bell className="size-4" />
          {unread > 0 && <span className="num absolute right-1 top-1 grid min-w-4 place-items-center rounded-pill bg-accent px-1 text-[10px] font-semibold text-accent-fg">{unread}</span>}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-96 p-0">
        <div className="flex items-center justify-between border-b border-border px-3 py-2">
          <p className="text-sm font-semibold">Notifications</p>
          {unread > 0 && (
            <Button size="sm" variant="ghost" onClick={() => markAllRead()}>
              <CheckCheck /> Mark all read
            </Button>
          )}
        </div>
        <ul className="max-h-[60vh] overflow-y-auto">
          {items.length === 0 && <li className="px-3 py-8 text-center text-sm text-muted">You're all caught up.</li>}
          {items.map((n) => (
            <li key={n.id} className="border-b border-border last:border-0">
              <Link href={n.href ?? "#"} className="flex gap-2 px-3 py-2.5 hover:bg-surface-sunk">
                <span className={`mt-1.5 size-2 shrink-0 rounded-full ${n.read ? "bg-transparent" : "bg-primary"}`} aria-hidden />
                <span className="min-w-0">
                  <span className={`block text-sm ${n.read ? "" : "font-semibold"}`}>{n.title}</span>
                  {n.body && <span className="block truncate text-xs text-muted">{n.body}</span>}
                  <span className="block text-xs text-muted">{fmtRelative(n.at)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
