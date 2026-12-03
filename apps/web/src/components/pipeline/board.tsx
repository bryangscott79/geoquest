"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { MoveRight } from "lucide-react";
import { Kanban, ProjectCard, DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, toast, GROUP_CLASS, fmtUsd, cn } from "@gw/ui";
import { STAGE_LABEL, STAGE_GROUP, TRANSITIONS, type Stage } from "@gw/core";
import { moveStage } from "@/app/actions";
import type { PipelineItem } from "./types";

const BOARD: Stage[] = ["DISCOVERED", "QUALIFIED", "PURSUING", "TAKEOFF_REQUESTED", "QUOTED", "FOLLOW_UP", "WON", "SHOP_DRAWINGS", "DRAWINGS_APPROVED", "SENT_TO_PLANT", "IN_PRODUCTION", "READY_TO_SHIP", "SHIPPED"];

export function PipelineBoard({ items: initial, readOnly }: { items: PipelineItem[]; readOnly: boolean }) {
  const [items, setItems] = React.useState(initial);
  React.useEffect(() => setItems(initial), [initial]);
  const router = useRouter();

  const move = async (it: PipelineItem, to: Stage) => {
    const prev = items;
    setItems((xs) => xs.map((x) => (x.id === it.id ? { ...x, stage: to } : x)));
    const r = await moveStage(it.id, to);
    if (!r.ok) {
      setItems(prev);
      toast.error(r.error);
    } else {
      toast.success(`${it.name} → ${STAGE_LABEL[to]}`);
      router.refresh();
    }
  };

  return (
    <Kanban
      columns={BOARD.map((s) => {
        const list = items.filter((i) => i.stage === s);
        const total = list.reduce((n, i) => n + (i.estValueUsd ?? 0), 0);
        return {
          key: s,
          title: STAGE_LABEL[s],
          hint: (
            <span className="flex items-center gap-2">
              <span className={cn("inline-block size-2 rounded-full", GROUP_CLASS[STAGE_GROUP[s]].split(" ")[0])} aria-hidden />
              <span className="num">{fmtUsd(total, { compact: true })}</span>
            </span>
          ),
        };
      })}
      items={items}
      columnOf={(i) => i.stage}
      canDrop={(i, to) => TRANSITIONS[i.stage].includes(to as Stage)}
      onMove={readOnly ? undefined : (i, to) => move(i, to as Stage)}
      renderCard={(i, drag) => (
        <div key={i.id} className="relative">
          <ProjectCard p={i} href={`/projects/${i.id}`} compact draggable={drag.draggable} onDragStart={drag.onDragStart} />
          {!readOnly && TRANSITIONS[i.stage].length > 0 && (
            <div className="absolute right-2 top-2">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button type="button" className="grid size-6 place-items-center rounded-md bg-surface text-muted opacity-0 shadow-1 hover:text-fg focus-visible:opacity-100 group-hover:opacity-100 [div:hover>&]:opacity-100" aria-label={`Move ${i.name}`}>
                    <MoveRight className="size-3.5" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuLabel>Move to…</DropdownMenuLabel>
                  {TRANSITIONS[i.stage].map((s) => (
                    <DropdownMenuItem key={s} onSelect={() => move(i, s)}>{STAGE_LABEL[s]}</DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          )}
        </div>
      )}
    />
  );
}
