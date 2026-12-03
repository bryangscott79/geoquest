"use client";
import * as React from "react";
import { Plus, Upload } from "lucide-react";
import { Button, Dialog, DialogTrigger, DialogContent, Field, Input, Textarea, toast } from "@gw/ui";
import { createProjectAction } from "@/app/actions";

export function NewOpportunity() {
  const [pending, start] = React.useTransition();
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="primary"><Plus /> Add opportunity</Button>
      </DialogTrigger>
      <DialogContent title="Add an opportunity" description="Upload the plan set and specs. Groundwork scans every page, finds keyword evidence and drafts an extraction for you to review.">
        <form
          id="new-opp"
          className="flex flex-col gap-4"
          action={(fd) =>
            start(async () => {
              const r = await createProjectAction(fd);
              if (r && !r.ok) toast.error(r.error);
            })
          }
        >
          <Field label="Project name" htmlFor="np-name"><Input id="np-name" name="name" required minLength={2} placeholder="e.g. Bayou Lafourche Channel Armoring" /></Field>
          <div className="grid grid-cols-[1fr_80px_150px] gap-3">
            <Field label="City" htmlFor="np-city"><Input id="np-city" name="city" /></Field>
            <Field label="State" htmlFor="np-state"><Input id="np-state" name="state" maxLength={2} placeholder="LA" /></Field>
            <Field label="Bid date" htmlFor="np-bid"><Input id="np-bid" name="bidDate" type="date" /></Field>
          </div>
          <Field label="Owner / agency" htmlFor="np-owner"><Input id="np-owner" name="ownerAgency" placeholder="e.g. LA DOTD" /></Field>
          <Field label="Notes" htmlFor="np-desc"><Textarea id="np-desc" name="description" rows={2} /></Field>
          <Field label="Plans & specs (PDF, up to 200 MB each)" htmlFor="np-files" hint="Large 400+ page sets are fine — text is extracted page by page.">
            <label htmlFor="np-files" className="flex cursor-pointer items-center gap-2 rounded-md border border-dashed border-border-strong px-3 py-4 text-sm text-muted hover:border-primary">
              <Upload className="size-4" /> Choose files…
              <input id="np-files" name="files" type="file" multiple accept="application/pdf,.pdf" className="ml-2 text-xs" />
            </label>
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="submit" variant="primary" loading={pending}>Create & scan</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
