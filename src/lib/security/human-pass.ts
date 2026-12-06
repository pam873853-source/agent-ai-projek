/**
 * "Human pass" — cookie bertanda tangan HMAC-SHA256 yang membuktikan pengunjung
 * sudah lolos Cloudflare Turnstile. Hanya memakai Web Crypto agar bisa dipakai
 * di proxy (edge) maupun route handler (Node).
 *
 * Format nilai: `<expUnixSeconds>.<base64url(hmac(secret, "human:" + exp + ":" + uaHash))>`
 * Diikat ke User-Agent supaya cookie tidak bisa dibagikan begitu saja antar-bot.
 */
export const HUMAN_COOKIE = "agentai_human";
export const HUMAN_PASS_HOURS = 24;

const enc = new TextEncoder();

function b64url(buf: ArrayBuffer) {
  let s = "";
  for (const b of new Uint8Array(buf)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function key() {
  const secret = process.env.AUTH_SECRET || process.env.CLOUDFLARE_TURNSTILE_SECRET_KEY || "";
  return crypto.subtle.importKey("raw", enc.encode(`human-pass|${secret}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
}

async function sign(exp: number, ua: string) {
  const uaHash = b64url(await crypto.subtle.digest("SHA-256", enc.encode(ua.slice(0, 300))));
  return b64url(await crypto.subtle.sign("HMAC", await key(), enc.encode(`human:${exp}:${uaHash}`)));
}

export async function createHumanPass(ua: string) {
  const exp = Math.floor(Date.now() / 1000) + HUMAN_PASS_HOURS * 3600;
  return `${exp}.${await sign(exp, ua)}`;
}

export async function verifyHumanPass(value: string | undefined, ua: string) {
  if (!value) return false;
  const [expStr, sig] = value.split(".");
  const exp = Number(expStr);
  if (!sig || !Number.isFinite(exp) || exp < Date.now() / 1000) return false;
  const expected = await sign(exp, ua);
  if (expected.length !== sig.length) return false;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) diff |= sig.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

/** Gerbang landing page aktif bila kedua kunci Turnstile diisi dan tidak dimatikan lewat CLOUDFLARE_TURNSTILE_GATE=false. */
export function humanGateEnabled() {
  return Boolean(process.env.CLOUDFLARE_TURNSTILE_SITE_KEY?.trim() && process.env.CLOUDFLARE_TURNSTILE_SECRET_KEY?.trim())
    && process.env.CLOUDFLARE_TURNSTILE_GATE?.trim().toLowerCase() !== "false";
}

/** Hanya izinkan path relatif internal sebagai tujuan redirect. */
export function safeNext(next: unknown) {
  return typeof next === "string" && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") && !next.startsWith("/verify") ? next : "/";
}
