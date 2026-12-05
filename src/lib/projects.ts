import "server-only";
import { one } from "@/lib/db";
import { HttpError } from "@/lib/errors";

export async function ownProject(id: string, userId: string) {
  const p = await one<{ id: string; name: string; description: string; source: string; created_at: Date; updated_at: Date }>(
    `SELECT id, name, description, source, created_at, updated_at FROM projects WHERE id = $1 AND user_id = $2`, [id, userId]);
  if (!p) throw new HttpError(404, "Proyek tidak ditemukan");
  return p;
}
