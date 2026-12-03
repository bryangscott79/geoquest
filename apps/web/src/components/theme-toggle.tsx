"use client";
import * as React from "react";
import { Moon, Sun, Monitor } from "lucide-react";
import { IconButton } from "@gw/ui";

type Mode = "light" | "dark" | "system";
const NEXT: Record<Mode, Mode> = { system: "light", light: "dark", dark: "system" };

export function ThemeToggle() {
  const [mode, setMode] = React.useState<Mode>("system");
  React.useEffect(() => {
    try {
      const t = localStorage.getItem("gw.theme");
      if (t === "light" || t === "dark") setMode(t);
    } catch {}
  }, []);
  const apply = (m: Mode) => {
    setMode(m);
    try {
      if (m === "system") {
        localStorage.removeItem("gw.theme");
        delete document.documentElement.dataset.theme;
      } else {
        localStorage.setItem("gw.theme", m);
        document.documentElement.dataset.theme = m;
      }
    } catch {}
  };
  const Icon = mode === "light" ? Sun : mode === "dark" ? Moon : Monitor;
  return (
    <IconButton label={`Theme: ${mode} (click for ${NEXT[mode]})`} onClick={() => apply(NEXT[mode])}>
      <Icon />
    </IconButton>
  );
}
