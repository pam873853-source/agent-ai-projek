"use client";
import { useEffect } from "react";

/**
 * Saat halaman dipulihkan dari back/forward cache browser (mis. tombol Back setelah logout),
 * muat ulang dari server agar status login dicek lagi dan sesi yang sudah keluar tidak tampil.
 */
export function NoBackCache() {
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => { if (e.persisted) location.reload(); };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);
  return null;
}
