"use client";
import * as React from "react";
import { useRouter, usePathname } from "next/navigation";
import { Tabs, TabsList, TabsTrigger } from "@gw/ui";

const TABS = [
  { v: "overview", l: "Overview" },
  { v: "evidence", l: "Documents & Evidence" },
  { v: "contacts", l: "Contacts" },
  { v: "quotes", l: "Quotes & PO" },
  { v: "engineering", l: "Engineering" },
  { v: "production", l: "Production" },
  { v: "activity", l: "Activity" },
] as const;

export function ProjectTabs({ initial, counts, draftReview, children }: { initial: string; counts: Partial<Record<string, number>>; draftReview: boolean; children: React.ReactNode }) {
  const [tab, setTab] = React.useState(TABS.some((t) => t.v === initial) ? initial : "overview");
  const router = useRouter();
  const path = usePathname();
  return (
    <Tabs
      value={tab}
      onValueChange={(v) => {
        setTab(v);
        router.replace(`${path}?tab=${v}`, { scroll: false });
      }}
    >
      <TabsList>
        {TABS.map((t) => (
          <TabsTrigger key={t.v} value={t.v}>
            {t.l}
            {t.v === "evidence" && draftReview ? (
              <span className="ml-1.5 inline-block size-2 rounded-full bg-urgent" aria-label="(review needed)" />
            ) : counts[t.v] ? (
              <span className="num ml-1.5 text-xs text-muted">{counts[t.v]}</span>
            ) : null}
          </TabsTrigger>
        ))}
      </TabsList>
      {children}
    </Tabs>
  );
}
