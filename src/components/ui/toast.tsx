"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import clsx from "clsx";

type Kind = "success" | "error" | "info" | "warning";
interface Toast { id: number; kind: Kind; title: string; body?: string; duration: number }
const Ctx = createContext<(kind: Kind, title: string, body?: string) => void>(() => {});

const ICON = { success: CheckCircle2, error: AlertCircle, info: Info, warning: AlertTriangle };

function ToastItem({ t, onClose }: { t: Toast; onClose: () => void }) {
  const [paused, setPaused] = useState(false);
  const left = useRef(t.duration);
  const started = useRef(Date.now());
  useEffect(() => {
    if (paused) { left.current -= Date.now() - started.current; return; }
    started.current = Date.now();
    const id = setTimeout(onClose, Math.max(400, left.current));
    return () => clearTimeout(id);
  }, [paused, onClose]);
  const Icon = ICON[t.kind];
  return (
    <motion.div layout initial={{ opacity: 0, y: 16, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, x: 40, transition: { duration: 0.15 } }}
      transition={{ type: "spring", stiffness: 420, damping: 32 }}
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
      role={t.kind === "error" ? "alert" : "status"}
      className="pointer-events-auto relative overflow-hidden rounded-xl border border-line bg-card shadow-2xl shadow-black/40">
      <div className="flex items-start gap-3 p-3.5 pr-10">
        <span className={clsx("grid size-8 shrink-0 place-items-center rounded-lg border",
          t.kind === "error" ? "border-danger-line bg-danger-bg text-danger" : t.kind === "warning" ? "border-warn-line bg-warn-bg text-warn" : "border-line bg-input text-fg")}>
          <Icon className="size-4" />
        </span>
        <div className="min-w-0 flex-1 pt-0.5">
          <p className="text-sm font-medium leading-snug">{t.title}</p>
          {t.body && <p className="mt-0.5 break-words text-xs leading-relaxed text-muted">{t.body}</p>}
        </div>
      </div>
      <button aria-label="Tutup notifikasi" onClick={onClose} className="absolute right-2 top-2 grid size-7 place-items-center rounded-md text-muted hover:bg-card-2 hover:text-fg"><X className="size-4" /></button>
      <motion.div className={clsx("absolute bottom-0 left-0 h-0.5", t.kind === "error" ? "bg-danger" : t.kind === "warning" ? "bg-warn" : "bg-fg/40")}
        initial={{ width: "100%" }} animate={{ width: paused ? undefined : "0%" }} transition={{ duration: t.duration / 1000, ease: "linear" }} />
    </motion.div>
  );
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const remove = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const push = useCallback((kind: Kind, title: string, body?: string) => {
    const id = Date.now() + Math.random();
    const duration = kind === "error" ? 7000 : body ? 5500 : 4000;
    setToasts((t) => [...t.slice(-3), { id, kind, title, body, duration }]);
  }, []);
  return (
    <Ctx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-3 bottom-[max(1rem,env(safe-area-inset-bottom))] z-[120] flex flex-col gap-2 sm:inset-x-auto sm:right-4 sm:w-[380px]" aria-live="polite">
        <AnimatePresence initial={false}>
          {toasts.map((t) => <ToastItem key={t.id} t={t} onClose={() => remove(t.id)} />)}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
