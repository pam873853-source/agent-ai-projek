"use client";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, unknown>) => string;
      reset: (id?: string) => void;
      remove: (id?: string) => void;
    };
  }
}

const SCRIPT = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let scriptPromise: Promise<void> | null = null;
let configPromise: Promise<string | null> | null = null;

function loadScript() {
  if (window.turnstile) return Promise.resolve();
  scriptPromise ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = SCRIPT; s.async = true; s.defer = true;
    s.onload = () => resolve();
    s.onerror = () => { scriptPromise = null; reject(new Error("load")); };
    document.head.appendChild(s);
  });
  return scriptPromise;
}

function loadSiteKey() {
  configPromise ??= fetch("/api/auth/turnstile", { cache: "no-store" })
    .then((r) => r.json()).then((d) => (d?.siteKey as string) ?? null)
    .catch(() => { configPromise = null; return null; });
  return configPromise;
}

export type TurnstileHandle = { reset: () => void };

/**
 * Widget Cloudflare Turnstile. onToken(null) dipanggil saat token kedaluwarsa/galat.
 * onReady(enabled) memberi tahu form apakah verifikasi diperlukan.
 */
export const Turnstile = forwardRef<TurnstileHandle, { action: string; onToken: (t: string | null) => void; onReady?: (enabled: boolean) => void }>(
  function Turnstile({ action, onToken, onReady }, ref) {
    const box = useRef<HTMLDivElement>(null);
    const widget = useRef<string | null>(null);
    const cb = useRef({ onToken, onReady });
    cb.current = { onToken, onReady };
    const [state, setState] = useState<"loading" | "off" | "on" | "error">("loading");

    useImperativeHandle(ref, () => ({
      reset: () => { cb.current.onToken(null); if (widget.current && window.turnstile) window.turnstile.reset(widget.current); },
    }));

    useEffect(() => {
      let cancelled = false;
      (async () => {
        const siteKey = await loadSiteKey();
        if (cancelled) return;
        if (!siteKey) { setState("off"); cb.current.onReady?.(false); return; }
        cb.current.onReady?.(true);
        try { await loadScript(); } catch { if (!cancelled) setState("error"); return; }
        if (cancelled || !box.current || !window.turnstile) return;
        const dark = (document.documentElement.dataset.theme ?? "dark") !== "light";
        widget.current = window.turnstile.render(box.current, {
          sitekey: siteKey,
          action,
          theme: dark ? "dark" : "light",
          size: "flexible",
          language: "id",
          callback: (t: string) => cb.current.onToken(t),
          "expired-callback": () => cb.current.onToken(null),
          "timeout-callback": () => cb.current.onToken(null),
          "error-callback": () => { cb.current.onToken(null); },
        });
        setState("on");
      })();
      return () => {
        cancelled = true;
        if (widget.current && window.turnstile) { try { window.turnstile.remove(widget.current); } catch {} }
        widget.current = null;
      };
    }, [action]);

    if (state === "off") return null;
    return (
      <div className="min-h-[65px]">
        <div ref={box} className="w-full" />
        {state === "loading" && <div className="h-[65px] animate-pulse rounded-lg border border-line bg-input" aria-label="Memuat verifikasi anti-bot" />}
        {state === "error" && <p role="alert" className="rounded-lg border border-danger-line bg-danger-bg px-3 py-2 text-xs text-danger">Verifikasi anti-bot Cloudflare gagal dimuat. Periksa koneksi atau matikan pemblokir iklan, lalu muat ulang halaman.</p>}
      </div>
    );
  },
);
