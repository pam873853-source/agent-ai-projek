import { route, json, readJson } from "@/lib/api";
import { one, query } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { profileSchema } from "@/lib/validation/schemas";

export const PATCH = route(async (req, { user }) => {
  const data = profileSchema.parse(await readJson(req));
  if (data.email) {
    const taken = await one(`SELECT id FROM users WHERE lower(email) = lower($1) AND id <> $2`, [data.email, user.id]);
    if (taken) throw new HttpError(409, "Email sudah digunakan");
  }
  await query(`UPDATE users SET name = $2, email = COALESCE(NULLIF($3, ''), email), updated_at = now() WHERE id = $1`, [user.id, data.name, data.email ?? ""]);
  return json({ ok: true });
}, { skipMaintenance: true });
