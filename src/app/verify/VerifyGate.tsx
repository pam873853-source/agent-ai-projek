"use client";
import { useRef, useState } from "react";
import { ShieldCheck, Loader2, RotateCw } from "lucide-react";
import { Logo } from "@/components/ui/logo";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { Turnstile, type TurnstileHandle } from "@/components/auth/Turnstile";

type Phase = "challenge" | "checking" | "done" | "error";

export function VerifyGate({ next }: { next: string }) {
  const ts = useRef<TurnstileHandle>(null);
  const [phase, setPhase] = useState<Phase>("challenge");
  const [error, setError] = useState("");

  const go = () => window.location.replace(next);

  const onToken = async (token: string | null) => {
    if (!token) return;
    setPhase("checking"); setError("");
    try {
      const res = await fetch("/api/auth/turnstile", {
        method: "POST",
        headers: { "content-type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ turnstileToken: token, next }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
      setPhase("done");
      window.location.replace(data.next ?? next);
    } catch (e: any) {
      setPhase("error"); setError(e.message || "Verifikasi gagal");
      ts.current?.reset();
    }
  };

  return (
    <main className="grid-bg relative grid min-h-dvh place-items-center px-5 pb-10 pt-20">
      <div className="absolute right-4 top-4"><ThemeToggle /></div>
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center"><Logo /></div>
        <div className="card p-6 sm:p-8">
          <div className="mb-4 grid h-11 w-11 place-items-center rounded-xl border border-line bg-input">
            <ShieldCheck className="h-5 w-5" aria-hidden />
          </div>
          <h1 className="text-xl font-semibold tracking-tight">Memeriksa keamanan koneksi</h1>
          <p className="mt-1 text-sm text-muted">Cloudflare sedang memastikan Anda manusia, bukan bot. Biasanya selesai otomatis dalam beberapa detik.</p>
          <div className="mt-6 space-y-3">
            <Turnstile ref={ts} action="gate" onToken={onToken} onReady={(on) => { if (!on) go(); }} />
            {phase === "checking" && <p className="flex items-center gap-2 text-xs text-muted"><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />Memverifikasi…</p>}
            {phase === "done" && <p className="flex items-center gap-2 text-xs text-muted"><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />Berhasil, membuka halaman…</p>}
            {phase === "error" && (
              <div role="alert" className="rounded-lg border border-danger-line bg-danger-bg px-3 py-2 text-xs text-danger">
                <p>{error}</p>
                <button type="button" onClick={() => { setPhase("challenge"); ts.current?.reset(); }} className="mt-2 inline-flex items-center gap-1 font-medium underline-offset-4 hover:underline">
                  <RotateCw className="h-3 w-3" aria-hidden />Coba lagi
                </button>
              </div>
            )}
          </div>
        </div>
        <p className="mt-6 text-center text-xs text-muted">Dilindungi oleh Cloudflare Turnstile. Verifikasi berlaku {24} jam di perangkat ini.</p>
      </div>
    </main>
  );
}
