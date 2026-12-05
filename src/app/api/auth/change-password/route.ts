import { route, json, readJson } from "@/lib/api";
import { hashPassword, verifyPassword } from "@/lib/auth";
import { one, query } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { changePasswordSchema } from "@/lib/validation/schemas";

export const POST = route(async (req, { user }) => {
  const data = changePasswordSchema.parse(await readJson(req));
  const row = await one<{ password_hash: string }>(`SELECT password_hash FROM users WHERE id = $1`, [user.id]);
  if (!row || !(await verifyPassword(row.password_hash, data.currentPassword))) throw new HttpError(400, "Password saat ini salah");
  if (data.currentPassword === data.newPassword) throw new HttpError(400, "Password baru harus berbeda");
  await query(`UPDATE users SET password_hash = $2, must_change_password = FALSE, updated_at = now() WHERE id = $1`, [user.id, await hashPassword(data.newPassword)]);
  await query(`DELETE FROM sessions WHERE user_id = $1 AND id <> $2`, [user.id, user.sessionId]);
  return json({ ok: true });
}, { allowPasswordChange: true, skipMaintenance: true });
