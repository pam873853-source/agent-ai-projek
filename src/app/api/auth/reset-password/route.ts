import { publicRoute, json, readJson } from "@/lib/api";
import { clientInfo, hashPassword } from "@/lib/auth";
import { one, query } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { rateLimit } from "@/lib/security/rate-limit";
import { sha256 } from "@/lib/security/crypto";
import { resetSchema } from "@/lib/validation/schemas";

export const POST = publicRoute(async (req) => {
  const { ip } = await clientInfo();
  await rateLimit(`reset:${ip}`, 10, 3600);
  const { token, password } = resetSchema.parse(await readJson(req));
  const row = await one<{ id: string; user_id: string }>(
    `SELECT id, user_id FROM password_resets WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()`, [sha256(token)],
  );
  if (!row) throw new HttpError(400, "Tautan reset tidak valid atau sudah kedaluwarsa");
  await query(`UPDATE users SET password_hash = $2, must_change_password = FALSE, updated_at = now() WHERE id = $1`, [row.user_id, await hashPassword(password)]);
  await query(`UPDATE password_resets SET used_at = now() WHERE id = $1`, [row.id]);
  await query(`DELETE FROM sessions WHERE user_id = $1`, [row.user_id]);
  return json({ ok: true });
});
