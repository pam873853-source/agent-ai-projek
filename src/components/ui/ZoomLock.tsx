"use client";
import { useEffect } from "react";

/**
 * Prevents page zoom: pinch-zoom (incl. iOS Safari which ignores user-scalable=no),
 * Ctrl/Cmd + wheel / + / - zoom on desktop. Double-tap zoom is disabled via CSS `touch-action: manipulation`.
 */
export function ZoomLock() {
  useEffect(() => {
    const prevent = (e: Event) => e.preventDefault();
    const onTouch = (e: TouchEvent) => { if (e.touches.length > 1) e.preventDefault(); };
    const onWheel = (e: WheelEvent) => { if (e.ctrlKey || e.metaKey) e.preventDefault(); };
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && ["+", "-", "=", "_", "0"].includes(e.key)) e.preventDefault();
    };
    document.addEventListener("gesturestart", prevent, { passive: false });
    document.addEventListener("gesturechange", prevent, { passive: false });
    document.addEventListener("touchmove", onTouch, { passive: false });
    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("gesturestart", prevent);
      document.removeEventListener("gesturechange", prevent);
      document.removeEventListener("touchmove", onTouch);
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKey);
    };
  }, []);
  return null;
}
