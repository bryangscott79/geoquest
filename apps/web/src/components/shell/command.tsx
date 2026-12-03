"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Search, FolderKanban, User, Building2, Radar, KanbanSquare, MailCheck, LineChart, Settings, Ruler } from "lucide-react";
import { Kbd, StageBadge } from "@gw/ui";
import type { Stage } from "@gw/core";

type Results = {
  projects: Array<{ id: string; name: string; number: string; city: string | null; state: string | null; stage: Stage }>;
  contacts: Array<{ id: string; name: string; email: string | null }>;
  orgs: Array<{ id: string; name: string; type: string }>;
};

const PAGES = [
  { href: "/radar", label: "Radar", icon: Radar },
  { href: "/pipeline", label: "Pipeline", icon: KanbanSquare },
  { href: "/followups", label: "Follow-ups", icon: MailCheck },
  { href: "/engineering", label: "Engineering queue", icon: Ruler },
  { href: "/forecast", label: "Forecast", icon: LineChart },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function CommandMenu() {
  const [open, setOpen] = React.useState(false);
  const [q, setQ] = React.useState("");
  const [res, setRes] = React.useState<Results>({ projects: [], contacts: [], orgs: [] });
  const router = useRouter();

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  React.useEffect(() => {
    if (!q.trim()) return setRes({ projects: [], contacts: [], orgs: [] });
    const ctl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(q)}`, { signal: ctl.signal })
        .then((r) => r.json())
        .then(setRes)
        .catch(() => {});
    }, 150);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [q]);

  const go = (href: string) => {
    setOpen(false);
    setQ("");
    router.push(href);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-9 w-full max-w-md items-center gap-2 rounded-md border border-border-strong bg-surface px-3 text-sm text-muted hover:border-primary"
        aria-label="Search (Command K)"
      >
        <Search className="size-4" aria-hidden />
        <span className="flex-1 text-left">Search projects, contacts, firms…</span>
        <Kbd>⌘K</Kbd>
      </button>
      <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-[rgb(3_18_71/0.35)]" />
          <DialogPrimitive.Content className="fixed left-1/2 top-[12vh] z-50 w-[min(640px,calc(100vw-32px))] -translate-x-1/2 overflow-hidden rounded-lg border border-border bg-surface-raised shadow-3">
            <DialogPrimitive.Title className="sr-only">Search</DialogPrimitive.Title>
            <DialogPrimitive.Description className="sr-only">Search projects, contacts and firms, or jump to a page.</DialogPrimitive.Description>
            <Command shouldFilter={false} label="Global search">
              <div className="flex items-center gap-2 border-b border-border px-3">
                <Search className="size-4 text-muted" aria-hidden />
                <Command.Input value={q} onValueChange={setQ} placeholder="Search…" className="h-12 flex-1 bg-transparent text-md outline-none placeholder:text-muted" autoFocus />
                <Kbd>Esc</Kbd>
              </div>
              <Command.List className="max-h-[60vh] overflow-y-auto p-2 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-muted">
                <Command.Empty className="px-3 py-6 text-center text-sm text-muted">No matches.</Command.Empty>
                {!q && (
                  <Command.Group heading="Go to">
                    {PAGES.map((p) => (
                      <Item key={p.href} onSelect={() => go(p.href)}>
                        <p.icon className="size-4 text-muted" /> {p.label}
                      </Item>
                    ))}
                  </Command.Group>
                )}
                {res.projects.length > 0 && (
                  <Command.Group heading="Projects">
                    {res.projects.map((p) => (
                      <Item key={p.id} value={`p-${p.id}`} onSelect={() => go(`/projects/${p.id}`)}>
                        <FolderKanban className="size-4 text-muted" />
                        <span className="min-w-0 flex-1 truncate">
                          {p.name} <span className="num text-xs text-muted">{p.number}</span>
                        </span>
                        <StageBadge stage={p.stage} />
                      </Item>
                    ))}
                  </Command.Group>
                )}
                {res.contacts.length > 0 && (
                  <Command.Group heading="Contacts">
                    {res.contacts.map((c) => (
                      <Item key={c.id} value={`c-${c.id}`} onSelect={() => go(`/pipeline?q=${encodeURIComponent(c.name)}`)}>
                        <User className="size-4 text-muted" /> {c.name} <span className="text-xs text-muted">{c.email}</span>
                      </Item>
                    ))}
                  </Command.Group>
                )}
                {res.orgs.length > 0 && (
                  <Command.Group heading="Firms">
                    {res.orgs.map((o) => (
                      <Item key={o.id} value={`o-${o.id}`} onSelect={() => go(`/pipeline?q=${encodeURIComponent(o.name)}`)}>
                        <Building2 className="size-4 text-muted" /> {o.name} <span className="text-xs capitalize text-muted">{o.type}</span>
                      </Item>
                    ))}
                  </Command.Group>
                )}
              </Command.List>
            </Command>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </>
  );
}

function Item(props: React.ComponentProps<typeof Command.Item>) {
  return <Command.Item {...props} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-2 text-sm aria-selected:bg-primary-soft aria-selected:text-primary-soft-fg" />;
}
