import { publicRoute, json, readJson } from "@/lib/api";
import { clientInfo, createSession, hashPassword } from "@/lib/auth";
import { one } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { rateLimit } from "@/lib/security/rate-limit";
import { verifyTurnstile } from "@/lib/security/turnstile";
import { getSetting, assertSystemAvailable } from "@/lib/system";
import { registerSchema } from "@/lib/validation/schemas";
import { notify } from "@/lib/notifications";

export const POST = publicRoute(async (req) => {
  const { ip } = await clientInfo();
  await rateLimit(`register:${ip}`, 5, 3600);
  await assertSystemAvailable(null);
  const settings = await getSetting<{ allowRegistration?: boolean }>("agent_settings", {});
  if (settings.allowRegistration === false) throw new HttpError(403, "Pendaftaran sedang ditutup oleh admin");
  const body = await readJson(req);
  const data = registerSchema.parse(body);
  await verifyTurnstile(body?.turnstileToken, ip, "register");
  if (process.env.ADMIN_USERNAME && data.username.toLowerCase() === process.env.ADMIN_USERNAME.toLowerCase()) throw new HttpError(409, "Username sudah digunakan");
  const exists = await one(`SELECT id FROM users WHERE lower(username) = lower($1) OR lower(email) = lower($2)`, [data.username, data.email]);
  if (exists) throw new HttpError(409, "Username atau email sudah terdaftar");
  const user = await one<{ id: string }>(
    `INSERT INTO users (email, username, name, password_hash) VALUES ($1,$2,$3,$4) RETURNING id`,
    [data.email, data.username, data.name, await hashPassword(data.password)],
  );
  await createSession(user!.id);
  await notify(user!.id, "Selamat datang di AGENT AI", "Enam pekerja AI siap membantu Anda.", "SUCCESS", "/workspace");
  return json({ ok: true }, 201);
});
