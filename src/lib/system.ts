import "server-only";
import { one, query } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import type { SessionUser } from "@/lib/auth";

export type SystemStatus = "ONLINE" | "MAINTENANCE" | "OFFLINE";

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const row = await one<{ value: T }>(`SELECT value FROM system_settings WHERE key = $1`, [key]);
  return row ? row.value : fallback;
}

export async function setSetting(key: string, value: unknown, userId?: string) {
  await query(
    `INSERT INTO system_settings (key, value, updated_by, updated_at) VALUES ($1, $2::jsonb, $3, now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
    [key, JSON.stringify(value), userId ?? null],
  );
}

export async function getSystemStatus(): Promise<SystemStatus> {
  try {
    return await getSetting<SystemStatus>("system_status", "ONLINE");
  } catch {
    return "OFFLINE"; // database unreachable
  }
}

/** Backend enforcement of maintenance / offline mode. Admins always pass. */
export async function assertSystemAvailable(user: SessionUser | null) {
  if (user?.role === "ADMIN") return;
  const status = await getSystemStatus();
  if (status === "MAINTENANCE") throw new HttpError(503, "Sistem sedang dalam maintenance", "MAINTENANCE");
  if (status === "OFFLINE") throw new HttpError(503, "Sistem sedang offline", "OFFLINE");
}

export async function adminLog(adminId: string, action: string, target: string | null, details: unknown, ip?: string) {
  await query(`INSERT INTO admin_logs (admin_id, action, target, details, ip) VALUES ($1, $2, $3, $4::jsonb, $5)`, [
    adminId, action, target, JSON.stringify(details ?? {}), ip ?? null,
  ]);
}
