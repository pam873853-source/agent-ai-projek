"use client";
import { Monitor, Moon, Sun } from "lucide-react";
import clsx from "clsx";
import { useTheme, type ThemeMode } from "./ThemeProvider";

const OPTIONS: { mode: ThemeMode; label: string; Icon: typeof Sun }[] = [
  { mode: "system", label: "Sistem", Icon: Monitor },
  { mode: "dark", label: "Gelap", Icon: Moon },
  { mode: "light", label: "Terang", Icon: Sun },
];

/** Segmented control: Sistem / Gelap / Terang. `withLabels` shows text next to the icons. */
export function ThemeToggle({ withLabels = false, className }: { withLabels?: boolean; className?: string }) {
  const { mode, setMode } = useTheme();
  return (
    <div role="radiogroup" aria-label="Mode tampilan" className={clsx("inline-flex items-center gap-0.5 rounded-lg border border-line bg-card p-0.5", className)}>
      {OPTIONS.map(({ mode: m, label, Icon }) => {
        const active = mode === m;
        return (
          <button key={m} type="button" role="radio" aria-checked={active} aria-label={`Mode ${label}`} title={`Mode ${label}`} onClick={() => setMode(m)}
            className={clsx("focus-ring inline-flex h-8 items-center justify-center gap-1.5 rounded-md text-xs transition-colors",
              withLabels ? "flex-1 px-3" : "w-8",
              active ? "bg-fg text-bg" : "text-muted hover:bg-card-2 hover:text-fg")}>
            <Icon className="size-3.5" />
            {withLabels && <span>{label}</span>}
          </button>
        );
      })}
    </div>
  );
}
