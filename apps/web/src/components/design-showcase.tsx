"use client";
import * as React from "react";
import { Bell, Plus, Trash2, Mail, Search } from "lucide-react";
import {
  Button, IconButton, Input, Textarea, Select, Checkbox, Switch, Field, Tooltip, Popover, PopoverTrigger, PopoverContent, Dialog, DialogTrigger, DialogContent,
  SheetContent, Tabs, TabsList, TabsTrigger, TabsContent, Badge, Kbd, Skeleton, Avatar, Card, CardHeader, EmptyState, toast, StatTile, Sparkline,
  StackedBarChart, DataTable, Kanban, ProjectCard, ScoreBadge, SpecChip, StageBadge, StageStepper, UrgencyFlag, EvidenceSnippet, AdapterStatus, Timeline,
  type Column,
} from "@gw/ui";
import { STAGES, SPEC_STATUSES, type Stage } from "@gw/core";

const demo = [
  { id: "1", name: "Bayou Terrebonne Channel Armoring", number: "GQ-26-0001", city: "Houma", state: "LA", stage: "QUALIFIED" as Stage, score: 88, specStatus: "direct_ours" as const, estValueUsd: 120000, sqFt: 48000, bidDate: "2027-01-14", owner: "Emily Carter", urgency: "soon" },
  { id: "2", name: "SR-87 Bridge Scour Countermeasures", number: "GQ-26-0002", city: "Port Arthur", state: "TX", stage: "QUOTED" as Stage, score: 72, specStatus: "direct_competitor" as const, estValueUsd: 64000, sqFt: 35100, bidDate: "2026-12-09", owner: "Emily Carter", urgency: "urgent" },
  { id: "3", name: "Brunswick Harbor Shoreline", number: "GQ-26-0003", city: "Brunswick", state: "GA", stage: "WON" as Stage, score: 77, specStatus: "value_engineer" as const, estValueUsd: 310000, sqFt: 26500, bidDate: "2026-11-20", owner: "Marcus Webb", urgency: "normal" },
];
const cols: Column<(typeof demo)[number]>[] = [
  { key: "score", header: "Score", cell: (r) => <ScoreBadge score={r.score} size="sm" />, sortValue: (r) => r.score },
  { key: "name", header: "Project", cell: (r) => r.name, sortValue: (r) => r.name },
  { key: "stage", header: "Stage", cell: (r) => <StageBadge stage={r.stage} /> },
  { key: "value", header: "Value", align: "right", cell: (r) => `$${r.estValueUsd.toLocaleString()}`, sortValue: (r) => r.estValueUsd },
];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card>
      <CardHeader title={title} />
      <div className="flex flex-col gap-4 p-4">{children}</div>
    </Card>
  );
}

export function DesignShowcase() {
  const [sw, setSw] = React.useState(true);
  return (
    <>
      <Section title="Buttons">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary">Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger"><Trash2 /> Danger</Button>
          <Button variant="accent">Accent (rare)</Button>
          <Button variant="link">Link</Button>
          <Button variant="primary" loading>Loading</Button>
          <Button variant="primary" disabled>Disabled</Button>
          <Button variant="primary" size="sm"><Plus /> Small</Button>
          <IconButton label="Notifications"><Bell /></IconButton>
          <Kbd>⌘K</Kbd>
        </div>
      </Section>
      <Section title="Inputs">
        <div className="grid gap-4 md:grid-cols-3">
          <Field label="Text" htmlFor="ds-t" hint="Helper text"><Input id="ds-t" placeholder="Placeholder" /></Field>
          <Field label="Invalid" htmlFor="ds-i" error="Required"><Input id="ds-i" aria-invalid="true" /></Field>
          <Field label="Select" htmlFor="ds-s"><Select id="ds-s"><option>Fabric-formed concrete</option><option>ACB</option></Select></Field>
          <Field label="Date" htmlFor="ds-d"><Input id="ds-d" type="date" /></Field>
          <Field label="Textarea" htmlFor="ds-ta" className="md:col-span-2"><Textarea id="ds-ta" rows={2} /></Field>
          <div className="flex items-center gap-6">
            <label className="flex items-center gap-2 text-sm"><Checkbox defaultChecked /> Checkbox</label>
            <label className="flex items-center gap-2 text-sm"><Switch checked={sw} onCheckedChange={setSw} /> Switch</label>
          </div>
        </div>
      </Section>
      <Section title="Overlays & feedback">
        <div className="flex flex-wrap items-center gap-2">
          <Tooltip content="Tooltip text"><Button>Tooltip</Button></Tooltip>
          <Popover><PopoverTrigger asChild><Button>Popover</Button></PopoverTrigger><PopoverContent className="w-60 text-sm">Popover content on a raised surface.</PopoverContent></Popover>
          <Dialog><DialogTrigger asChild><Button>Dialog</Button></DialogTrigger><DialogContent title="Dialog title" description="Supporting text" footer={<Button variant="primary">Confirm</Button>}>Body</DialogContent></Dialog>
          <Dialog><DialogTrigger asChild><Button>Sheet</Button></DialogTrigger><SheetContent title="Sheet" description="Right-side drawer">Drawer body</SheetContent></Dialog>
          <Button onClick={() => toast.success("Saved and rescored")}>Toast</Button>
          <Button onClick={() => toast.error("Can't move to Quoted: record a quote first.")}>Error toast</Button>
        </div>
        <div className="flex items-center gap-3"><Skeleton className="h-8 w-40" /><Skeleton className="size-8 rounded-full" /><Avatar name="Emily Carter" /><Avatar name="Nelson Ortiz" size={36} /></div>
        <Tabs defaultValue="a"><TabsList><TabsTrigger value="a">Overview</TabsTrigger><TabsTrigger value="b">Evidence</TabsTrigger></TabsList><TabsContent value="a" className="text-sm">Tab A</TabsContent><TabsContent value="b" className="text-sm">Tab B</TabsContent></Tabs>
        <EmptyState icon={<Search />} title="Empty state">Explain what goes here and how to add it.</EmptyState>
      </Section>
      <Section title="Status — color is never the only signal">
        <div className="flex flex-wrap gap-1.5">{STAGES.map((s) => <StageBadge key={s} stage={s} />)}</div>
        <div className="flex flex-wrap gap-1.5">{SPEC_STATUSES.map((s) => <SpecChip key={s} status={s} />)}</div>
        <div className="flex flex-wrap items-center gap-4"><UrgencyFlag urgency="urgent" /><UrgencyFlag urgency="soon" /><UrgencyFlag urgency="overdue" /><Badge>Neutral badge</Badge><Badge className="bg-info text-info-fg" icon={<Mail />}>Info</Badge></div>
        <div className="flex items-center gap-4"><ScoreBadge score={92} size="lg" breakdown={{ spec: 35, keywords: 18, size: 20, runway: 12, displacement: 7 }} /><ScoreBadge score={61} /><ScoreBadge score={24} size="sm" /></div>
        <StageStepper stage="QUOTED" allowed={["FOLLOW_UP", "WON"]} onSelect={() => {}} />
      </Section>
      <Section title="Data">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatTile label="Qualified" value="14" delta={{ value: "+3 this week", dir: "up", good: true }} />
          <StatTile label="Weighted forecast" value="$1.2M" delta={{ value: "−4%", dir: "down", good: false }} />
          <StatTile label="Quotes waiting" value="6" hint="over 14 days" />
          <Card className="p-4"><p className="text-sm text-muted">Sparkline</p><Sparkline values={[3, 5, 4, 8, 7, 11, 9, 14]} label="Qualified per week, rising" /></Card>
        </div>
        <StackedBarChart label="Example stacked bars" series={[{ key: "a", label: "Fabric-formed concrete" }, { key: "b", label: "ACB" }, { key: "c", label: "Riprap" }]} data={["Jan", "Feb", "Mar", "Apr"].map((x, i) => ({ x, values: { a: 40 + i * 10, b: 20 + i * 5, c: 10 } }))} format={(n) => `$${n}K`} />
        <DataTable id="design-demo" rows={demo} columns={cols} bulkActions={(sel) => <span className="text-sm">{sel.length} chosen</span>} />
        <Kanban columns={[{ key: "QUALIFIED", title: "Qualified" }, { key: "QUOTED", title: "Quoted" }, { key: "WON", title: "Won" }]} items={demo} columnOf={(i) => i.stage} renderCard={(i) => <ProjectCard key={i.id} p={i} />} />
        <Timeline items={[{ id: "1", at: new Date(), actor: "Emily Carter", title: "Quoted → Follow-up", body: "Sent day-14 follow-up." }, { id: "2", at: new Date(Date.now() - 86400000), actor: "Groundwork", title: "Scanned 420 pages", body: "37 keyword hits; extraction drafted." }]} />
      </Section>
      <Section title="Domain">
        <EvidenceSnippet page={187} term="fabric formed concrete" snippet="…revetment shall be fabric formed concrete mattress, articulating block type, 6-inch nominal thickness…" />
        <AdapterStatus adapters={[{ name: "Salesforce", mode: "mock", live: false, detail: "ADAPTER_SALESFORCE=mock" }, { name: "LLM (Anthropic)", mode: "live", live: true, detail: "last run 2m ago · ok" }, { name: "SharePoint", mode: "sharepoint", live: true, ok: false, detail: "missing: SHAREPOINT_SITE_ID" }]} />
      </Section>
    </>
  );
}
