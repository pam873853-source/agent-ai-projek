import { one } from "@/lib/db";
import { HttpError } from "@/lib/errors";

/** Fixed-window rate limiter stored in PostgreSQL so it works across serverless instances. */
export async function rateLimit(key: string, limit: number, windowSec: number) {
  const row = await one<{ count: number; reset_at: Date }>(
    `INSERT INTO rate_limits (key, count, reset_at) VALUES ($1, 1, now() + make_interval(secs => $2))
     ON CONFLICT (key) DO UPDATE SET
       count = CASE WHEN rate_limits.reset_at < now() THEN 1 ELSE rate_limits.count + 1 END,
       reset_at = CASE WHEN rate_limits.reset_at < now() THEN now() + make_interval(secs => $2) ELSE rate_limits.reset_at END
     RETURNING count, reset_at`,
    [key, windowSec],
  );
  if (row && row.count > limit) {
    const retry = Math.max(1, Math.ceil((new Date(row.reset_at).getTime() - Date.now()) / 1000));
    throw new HttpError(429, `Terlalu banyak permintaan. Coba lagi dalam ${retry} detik.`);
  }
}
