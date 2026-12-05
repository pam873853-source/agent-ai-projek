"use client";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import clsx from "clsx";

/**
 * Tombol "Kembali". Kembali ke halaman sebelumnya jika masih di situs ini dan bukan halaman
 * yang butuh login (supaya tidak terjebak bolak-balik di halaman login); selain itu ke `fallback`.
 */
export function BackButton({ fallback = "/", label = "Kembali", className }: { fallback?: string; label?: string; className?: string }) {
  const router = useRouter();
  const go = () => {
    try {
      const ref = document.referrer ? new URL(document.referrer) : null;
      const sameSite = ref && ref.origin === location.origin;
      const loopy = ref && /^\/(admin|dashboard|workers|workspace|projects|files|history|usage|settings|docs-app|change-password|login|register)(\/|$)/.test(ref.pathname);
      if (sameSite && !loopy && ref!.pathname !== location.pathname && history.length > 1) { router.back(); return; }
    } catch {}
    router.push(fallback);
  };
  return (
    <button type="button" onClick={go} className={clsx("focus-ring inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-card px-3 text-sm text-muted transition hover:border-line-2 hover:text-fg", className)}>
      <ArrowLeft className="size-4" />{label}
    </button>
  );
}
