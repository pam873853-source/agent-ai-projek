import { route, json } from "@/lib/api";
import { HttpError } from "@/lib/errors";
import { rateLimit } from "@/lib/security/rate-limit";
import { AVATAR_MAX_BYTES, avatarUrl, deleteAvatar, saveAvatar, sniffImage } from "@/lib/avatar";

export const dynamic = "force-dynamic";

/** Upload / ganti foto profil (multipart field "file"). */
export const POST = route(async (req, { user }) => {
  await rateLimit(`avatar:${user.id}`, 20, 3600);
  let form: FormData;
  try { form = await req.formData(); } catch { throw new HttpError(400, "Form upload tidak valid"); }
  const file = form.get("file");
  if (!(file instanceof Blob) || file.size === 0) throw new HttpError(400, "Pilih file gambar terlebih dahulu");
  if (file.size > AVATAR_MAX_BYTES) throw new HttpError(413, "Ukuran foto maksimal 2 MB");
  const buf = Buffer.from(await file.arrayBuffer());
  const mime = sniffImage(buf);
  if (!mime) throw new HttpError(415, "Format foto harus PNG, JPG, WEBP, atau GIF");
  const version = await saveAvatar(user.id, mime, buf);
  return json({ ok: true, avatarUrl: avatarUrl(user.id, version) });
}, { skipMaintenance: true });

/** Hapus foto profil (kembali ke inisial nama). */
export const DELETE = route(async (_req, { user }) => {
  await deleteAvatar(user.id);
  return json({ ok: true, avatarUrl: null });
}, { skipMaintenance: true });
