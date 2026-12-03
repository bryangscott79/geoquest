"use client";
import { Toaster, TooltipProvider } from "@gw/ui";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <TooltipProvider delayDuration={300}>
      {children}
      <Toaster position="bottom-right" toastOptions={{ className: "!bg-surface-raised !text-fg !border-border" }} />
    </TooltipProvider>
  );
}
