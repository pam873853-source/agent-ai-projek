import { publicRoute, json, readJson } from "@/lib/api";
import { clientInfo, createSession, ensureBootstrapAdmin, verifyPassword } from "@/lib/auth";
import { one } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { rateLimit } from "@/lib/security/rate-limit";
import { verifyTurnstile } from "@/lib/security/turnstile";
import { getSystemStatus } from "@/lib/system";
import { loginSchema } from "@/lib/validation/schemas";

// constant dummy hash so unknown users take similar time as wrong passwords
const DUMMY = "$argon2id$v=19$m=19456,t=2,p=1$c29tZXNhbHRzb21lc2FsdA$3d2kQ8oVfGQkA5aTq5o3Nq2o0nXr8m7bJ3VJmR4aT0Q";

export const POST = publicRoute(async (req) => {
  const { ip } = await clientInfo();
  const body = await readJson(req);
  const data = loginSchema.parse(body);
  await rateLimit(`login:ip:${ip}`, 20, 900);
  await verifyTurnstile(body?.turnstileToken, ip, "login");
  await rateLimit(`login:id:${data.identifier.toLowerCase()}`, 8, 900);
  await ensureBootstrapAdmin(data.identifier);
  const user = await one<{ id: string; password_hash: string; role: string; status: string; must_change_password: boolean }>(
    `SELECT id, password_hash, role, status, must_change_password FROM users WHERE lower(username) = lower($1) OR lower(email) = lower($1) LIMIT 1`,
    [data.identifier],
  );
  const ok = await verifyPassword(user?.password_hash ?? DUMMY, data.password);
  if (!user || !ok) throw new HttpError(401, "Username/email atau password salah");
  if (user.status === "BLOCKED") throw new HttpError(403, "Akun Anda diblokir oleh admin");
  if (data.adminOnly && user.role !== "ADMIN") throw new HttpError(403, "Akun ini bukan admin");
  const status = await getSystemStatus();
  if (status !== "ONLINE" && user.role !== "ADMIN") throw new HttpError(503, status === "MAINTENANCE" ? "Sistem sedang maintenance" : "Sistem sedang offline", status);
  await createSession(user.id);
  return json({ ok: true, role: user.role, mustChangePassword: user.must_change_password });
});
