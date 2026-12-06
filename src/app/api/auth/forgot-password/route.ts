import { publicRoute, json, readJson } from "@/lib/api";
import { clientInfo } from "@/lib/auth";
import { one, query } from "@/lib/db";
import { rateLimit } from "@/lib/security/rate-limit";
import { verifyTurnstile } from "@/lib/security/turnstile";
import { randomToken, sha256 } from "@/lib/security/crypto";
import { forgotSchema } from "@/lib/validation/schemas";

async function sendResetEmail(to: string, link: string) {
  const key = process.env.RESEND_API_KEY, from = process.env.EMAIL_FROM;
  if (!key || !from) {
    console.warn(`[auth] RESEND_API_KEY/EMAIL_FROM not set — password reset link for ${to}: ${link}`);
    return false;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ from, to, subject: "Reset password AGENT AI", html: `<p>Klik tautan berikut untuk mengatur ulang password (berlaku 30 menit):</p><p><a href="${link}">${link}</a></p>` }),
  });
  return res.ok;
}

export const POST = publicRoute(async (req) => {
  const { ip } = await clientInfo();
  await rateLimit(`forgot:${ip}`, 5, 3600);
  const body = await readJson(req);
  const { email } = forgotSchema.parse(body);
  await verifyTurnstile(body?.turnstileToken, ip, "forgot");
  const user = await one<{ id: string; email: string }>(`SELECT id, email FROM users WHERE lower(email) = lower($1) AND status = 'ACTIVE'`, [email]);
  if (user) {
    const token = randomToken(32);
    await query(`INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES ($1,$2, now() + interval '30 minutes')`, [user.id, sha256(token)]);
    const base = process.env.APP_URL ?? new URL(req.url).origin;
    await sendResetEmail(user.email, `${base}/reset-password?token=${token}`);
  }
  // identical response whether or not the account exists (no user enumeration)
  return json({ ok: true, message: "Jika email terdaftar, tautan reset password telah dikirim." });
});
