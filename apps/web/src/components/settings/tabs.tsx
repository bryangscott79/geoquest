"use client";
import * as React from "react";
import { useRouter, usePathname } from "next/navigation";
import { Tabs, TabsList, TabsTrigger } from "@gw/ui";

const TABS = [
  { v: "rules", l: "Keywords & criteria" },
  { v: "pipeline", l: "Stages & territories" },
  { v: "integrations", l: "Integrations" },
  { v: "sync", l: "Sync queue" },
  { v: "digest", l: "Digest preview" },
  { v: "users", l: "Users" },
];

export function SettingsTabs({ initial, pendingSync, children }: { initial: string; pendingSync: number; children: React.ReactNode }) {
  const [tab, setTab] = React.useState(TABS.some((t) => t.v === initial) ? initial : "rules");
  const router = useRouter();
  const path = usePathname();
  return (
    <Tabs value={tab} onValueChange={(v) => { setTab(v); router.replace(`${path}?tab=${v}`, { scroll: false }); }}>
      <TabsList>
        {TABS.map((t) => (
          <TabsTrigger key={t.v} value={t.v}>
            {t.l}
            {t.v === "sync" && pendingSync > 0 && <span className="num ml-1.5 rounded-pill bg-quoting px-1.5 text-[11px] text-quoting-fg">{pendingSync}</span>}
          </TabsTrigger>
        ))}
      </TabsList>
      {children}
    </Tabs>
  );
}
