import "server-only";
import { one, query } from "@/lib/db";

/**
 * Foto profil pengguna — disimpan di PostgreSQL (BYTEA) supaya permanen di Vercel
 * (tidak ada disk persisten) dan tetap ada setelah refresh / login ulang / redeploy.
 */
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
export const AVATAR_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"] as const;

let ready: Promise<void> | null = null;
/** Migrasi self-healing: membuat tabel bila `npm run db:push` belum dijalankan ulang. */
export function ensureAvatarTable() {
  ready ??= query(`CREATE TABLE IF NOT EXISTS user_avatars (
      user_id     UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      mime_type   TEXT NOT NULL,
      size        INTEGER NOT NULL,
      data        BYTEA NOT NULL,
      updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
    )`).then(() => undefined).catch((e) => { ready = null; throw e; });
  return ready;
}

/** Deteksi format dari magic bytes — jangan percaya Content-Type / ekstensi dari klien. SVG sengaja ditolak (XSS). */
export function sniffImage(buf: Buffer): (typeof AVATAR_TYPES)[number] | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "image/png";
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  if (buf.toString("ascii", 0, 4) === "GIF8") return "image/gif";
  return null;
}

export function avatarUrl(userId: string, version: number | null) {
  return version ? `/api/avatar/${userId}?v=${version}` : null;
}

/** Versi (timestamp) foto profil; null bila belum ada. Tidak pernah melempar error agar layout tetap tampil. */
export async function getAvatarVersion(userId: string): Promise<number | null> {
  try {
    await ensureAvatarTable();
    const row = await one<{ updated_at: Date }>(`SELECT updated_at FROM user_avatars WHERE user_id = $1`, [userId]);
    return row ? new Date(row.updated_at).getTime() : null;
  } catch (e) {
    console.error("[avatar] gagal membaca versi foto profil:", e);
    return null;
  }
}

export async function saveAvatar(userId: string, mime: string, data: Buffer) {
  await ensureAvatarTable();
  const row = await one<{ updated_at: Date }>(
    `INSERT INTO user_avatars (user_id, mime_type, size, data, updated_at) VALUES ($1,$2,$3,$4, now())
     ON CONFLICT (user_id) DO UPDATE SET mime_type = EXCLUDED.mime_type, size = EXCLUDED.size, data = EXCLUDED.data, updated_at = now()
     RETURNING updated_at`,
    [userId, mime, data.byteLength, data],
  );
  return new Date(row!.updated_at).getTime();
}

export async function deleteAvatar(userId: string) {
  await ensureAvatarTable();
  await query(`DELETE FROM user_avatars WHERE user_id = $1`, [userId]);
}

export async function loadAvatar(userId: string) {
  await ensureAvatarTable();
  return one<{ mime_type: string; data: Buffer; updated_at: Date }>(`SELECT mime_type, data, updated_at FROM user_avatars WHERE user_id = $1`, [userId]);
}
