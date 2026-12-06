import { HttpError } from "@/lib/errors";

/**
 * Cloudflare Turnstile (anti-bot CAPTCHA).
 * Aktif otomatis bila CLOUDFLARE_TURNSTILE_SITE_KEY & CLOUDFLARE_TURNSTILE_SECRET_KEY diisi.
 * Bila salah satu kosong, verifikasi dilewati (mode development / belum dikonfigurasi).
 */
export function turnstileSiteKey(): string | null {
  const site = process.env.CLOUDFLARE_TURNSTILE_SITE_KEY?.trim();
  const secret = process.env.CLOUDFLARE_TURNSTILE_SECRET_KEY?.trim();
  return site && secret ? site : null;
}

export function turnstileEnabled() {
  return turnstileSiteKey() !== null;
}

/** Verifikasi token dari widget. Melempar HttpError 400/503 bila gagal. */
export async function verifyTurnstile(token: unknown, ip?: string, action?: string) {
  if (!turnstileEnabled()) return;
  if (typeof token !== "string" || !token || token.length > 2048) {
    throw new HttpError(400, "Verifikasi anti-bot wajib diselesaikan. Centang kotak Cloudflare lalu coba lagi.", "CAPTCHA_REQUIRED");
  }
  const body = new URLSearchParams({ secret: process.env.CLOUDFLARE_TURNSTILE_SECRET_KEY!.trim(), response: token });
  if (ip && ip !== "unknown") body.set("remoteip", ip);
  let data: { success?: boolean; action?: string; hostname?: string; "error-codes"?: string[] };
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body,
      signal: AbortSignal.timeout(8000),
    });
    data = await res.json();
  } catch {
    throw new HttpError(503, "Layanan verifikasi Cloudflare tidak dapat dihubungi. Coba lagi sebentar.", "CAPTCHA_UNAVAILABLE");
  }
  if (!data.success) {
    const codes = data["error-codes"] ?? [];
    if (codes.includes("invalid-input-secret") || codes.includes("missing-input-secret")) {
      console.error("[turnstile] CLOUDFLARE_TURNSTILE_SECRET_KEY tidak valid:", codes);
    }
    const expired = codes.includes("timeout-or-duplicate");
    throw new HttpError(400, expired ? "Verifikasi anti-bot kedaluwarsa. Selesaikan ulang lalu kirim lagi." : "Verifikasi anti-bot gagal. Coba lagi.", "CAPTCHA_FAILED");
  }
  if (action && data.action && data.action !== action) {
    throw new HttpError(400, "Verifikasi anti-bot tidak cocok. Muat ulang halaman lalu coba lagi.", "CAPTCHA_FAILED");
  }
}
