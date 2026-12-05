// Server-safe (no "use client"): imported by the root layout to inline the pre-paint theme script.
export const THEME_STORAGE_KEY = "agentai-theme";

/**
 * Runs before first paint (inlined in <head>) so the page never flashes the wrong theme.
 * Only a UI preference is stored in localStorage — nothing related to auth.
 */
export const themeInitScript = `(function(){try{var k="${THEME_STORAGE_KEY}";var m=localStorage.getItem(k);if(m!=="dark"&&m!=="light")m="system";var r=m==="system"?(window.matchMedia("(prefers-color-scheme: light)").matches?"light":"dark"):m;var d=document.documentElement;d.dataset.theme=r;d.dataset.themeMode=m;}catch(e){document.documentElement.dataset.theme="dark";}})();`;

