"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Radar, KanbanSquare, MailCheck, Ruler, LineChart, Settings, Palette } from "lucide-react";
import { cn } from "@gw/ui";

const ITEMS = [
  { href: "/radar", label: "Radar", icon: Radar },
  { href: "/pipeline", label: "Pipeline", icon: KanbanSquare },
  { href: "/followups", label: "Follow-ups", icon: MailCheck, countKey: "followups" as const },
  { href: "/engineering", label: "Engineering", icon: Ruler, countKey: "engineering" as const },
  { href: "/forecast", label: "Forecast", icon: LineChart },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function Nav({ counts, showDesign }: { counts: { followups: number; engineering: number }; showDesign: boolean }) {
  const path = usePathname();
  const items = showDesign ? [...ITEMS, { href: "/design", label: "Design system", icon: Palette }] : ITEMS;
  return (
    <nav aria-label="Main" className="flex flex-col gap-0.5 px-2">
      {items.map((it) => {
        const active = path === it.href || path.startsWith(it.href + "/") || (it.href === "/pipeline" && path.startsWith("/projects"));
        const n = "countKey" in it && it.countKey ? counts[it.countKey] : 0;
        return (
          <Link
            key={it.href}
            href={it.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "group relative flex h-9 items-center gap-3 rounded-md px-3 text-sm font-medium text-muted transition-colors hover:bg-surface-sunk hover:text-fg",
              active && "bg-primary-soft text-primary-soft-fg hover:bg-primary-soft hover:text-primary-soft-fg",
            )}
          >
            {active && <span className="absolute inset-y-1.5 left-0 w-[3px] rounded-r bg-primary" aria-hidden />}
            <it.icon className="size-4 shrink-0" aria-hidden />
            <span className="hidden lg:inline">{it.label}</span>
            {n > 0 && <span className="num ml-auto hidden rounded-pill bg-surface-sunk px-1.5 text-[11px] text-fg lg:inline">{n}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
