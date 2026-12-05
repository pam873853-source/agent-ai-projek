"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";

export type ThemeMode = "system" | "dark" | "light";
export type ResolvedTheme = "dark" | "light";

import { THEME_STORAGE_KEY } from "./script";

interface Ctx { mode: ThemeMode; resolved: ResolvedTheme; setMode: (m: ThemeMode) => void }
const ThemeContext = createContext<Ctx>({ mode: "system", resolved: "dark", setMode: () => {} });

function systemTheme(): ResolvedTheme {
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

function apply(resolved: ResolvedTheme, mode: ThemeMode) {
  const el = document.documentElement;
  // disable transitions for one frame so colours switch instantly instead of animating
  el.classList.add("theme-switching");
  el.dataset.theme = resolved;
  el.dataset.themeMode = mode;
  document.querySelector('meta[name="theme-color"]:not([media])')?.setAttribute("content", resolved === "light" ? "#f6f6f6" : "#080808");
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove("theme-switching")));
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setModeState] = useState<ThemeMode>("system");
  const [resolved, setResolved] = useState<ResolvedTheme>("dark");

  useEffect(() => {
    const el = document.documentElement;
    const m = (el.dataset.themeMode as ThemeMode) || "system";
    setModeState(m);
    setResolved((el.dataset.theme as ResolvedTheme) || "dark");
  }, []);

  // follow OS changes while in "system" mode
  useEffect(() => {
    if (mode !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const on = () => { const r = systemTheme(); setResolved(r); apply(r, "system"); };
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [mode]);

  // keep several tabs in sync
  useEffect(() => {
    const on = (e: StorageEvent) => {
      if (e.key !== THEME_STORAGE_KEY) return;
      const m = (e.newValue === "dark" || e.newValue === "light" ? e.newValue : "system") as ThemeMode;
      const r = m === "system" ? systemTheme() : m;
      setModeState(m); setResolved(r); apply(r, m);
    };
    window.addEventListener("storage", on);
    return () => window.removeEventListener("storage", on);
  }, []);

  const setMode = useCallback((m: ThemeMode) => {
    const r = m === "system" ? systemTheme() : m;
    try { localStorage.setItem(THEME_STORAGE_KEY, m); } catch {}
    setModeState(m); setResolved(r); apply(r, m);
  }, []);

  return <ThemeContext.Provider value={{ mode, resolved, setMode }}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
