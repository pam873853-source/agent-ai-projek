"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, HelpCircle, LogOut, Trash2, Wrench, Power, X } from "lucide-react";
import clsx from "clsx";
import { Button } from "./primitives";

export type ConfirmTone = "default" | "warn" | "danger";
export type ConfirmIcon = "question" | "warning" | "trash" | "logout" | "maintenance" | "power";
export interface ConfirmOptions {
  title: string;
  description?: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: ConfirmTone;
  icon?: ConfirmIcon;
}

const ICONS = { question: HelpCircle, warning: AlertTriangle, trash: Trash2, logout: LogOut, maintenance: Wrench, power: Power };
const Ctx = createContext<(o: ConfirmOptions) => Promise<boolean>>(async () => false);

/** Dialog konfirmasi bergaya aplikasi — pengganti window.confirm() (yang menampilkan base URL situs). */
export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [opts, setOpts] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<((v: boolean) => void) | null>(null);
  const okRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  const confirm = useCallback((o: ConfirmOptions) => new Promise<boolean>((resolve) => {
    resolver.current?.(false);
    resolver.current = resolve;
    setOpts(o);
  }), []);

  const close = useCallback((v: boolean) => {
    resolver.current?.(v);
    resolver.current = null;
    setOpts(null);
  }, []);

  useEffect(() => {
    if (!opts) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(false); };
    window.addEventListener("keydown", onKey);
    const t = setTimeout(() => (opts.tone === "danger" ? cancelRef : okRef).current?.focus(), 50); // aksi berbahaya: fokus default di Batal
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); clearTimeout(t); document.body.style.overflow = prev; };
  }, [opts, close]);

  const tone = opts?.tone ?? "default";
  const Icon = ICONS[opts?.icon ?? (tone === "danger" ? "trash" : tone === "warn" ? "warning" : "question")];

  return (
    <Ctx.Provider value={confirm}>
      {children}
      <AnimatePresence>
        {opts && (
          <motion.div key="confirm" className="fixed inset-0 z-[130] flex items-end justify-center p-3 sm:items-center sm:p-6"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => close(false)} aria-hidden />
            <motion.div role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby={opts.description ? "confirm-desc" : undefined}
              initial={{ opacity: 0, y: 24, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 16, scale: 0.98 }}
              transition={{ type: "spring", stiffness: 420, damping: 32 }}
              className="relative w-full max-w-md overflow-hidden rounded-2xl border border-line bg-card shadow-2xl shadow-black/60">
              <div className={clsx("h-1 w-full", tone === "danger" ? "bg-danger" : tone === "warn" ? "bg-warn" : "bg-fg/20")} />
              <button type="button" aria-label="Tutup" onClick={() => close(false)} className="absolute right-3 top-4 grid size-8 place-items-center rounded-lg text-muted hover:bg-card-2 hover:text-fg"><X className="size-4" /></button>
              <div className="flex gap-4 p-5 pr-12 sm:p-6 sm:pr-12">
                <span className={clsx("grid size-11 shrink-0 place-items-center rounded-xl border",
                  tone === "danger" ? "border-danger-line bg-danger-bg text-danger" : tone === "warn" ? "border-warn-line bg-warn-bg text-warn" : "border-line bg-input text-fg")}>
                  <Icon className="size-5" />
                </span>
                <div className="min-w-0 pt-0.5">
                  <h2 id="confirm-title" className="text-base font-semibold leading-snug tracking-tight">{opts.title}</h2>
                  {opts.description && <div id="confirm-desc" className="mt-1.5 break-words text-sm leading-relaxed text-muted">{opts.description}</div>}
                </div>
              </div>
              <div className="flex flex-col-reverse gap-2 border-t border-line bg-input/40 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
                <Button ref={cancelRef} type="button" variant="secondary" onClick={() => close(false)} className="w-full sm:w-auto">{opts.cancelLabel ?? "Batal"}</Button>
                <Button ref={okRef} type="button" variant={tone === "danger" ? "danger" : "primary"} onClick={() => close(true)}
                  className={clsx("w-full sm:w-auto", tone === "danger" && "!border-danger !bg-danger !text-white hover:!opacity-90")}>
                  {opts.confirmLabel ?? "Ya, lanjutkan"}
                </Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </Ctx.Provider>
  );
}

export const useConfirm = () => useContext(Ctx);
