import "server-only";
import type { ProviderId } from "@/config/providers";
import { query } from "@/lib/db";
import { parseRateLimitHeaders } from "./rate-limit-parse";

/**
 * Persists the rate-limit numbers the provider actually returned. Never invents values:
 * if the response carried no rate-limit info, only status/error/captured_at are refreshed.
 */
export async function saveRateLimits(provider: ProviderId, model: string, headers: Headers, status: number, errorMessage?: string) {
  try {
    const snap = parseRateLimitHeaders(provider, headers, errorMessage);
    const is429 = status === 429;
    await query(
      `INSERT INTO provider_rate_limits (provider, model, status_code, buckets, retry_after_s, quota, last_error, last_429_at, captured_at)
       VALUES ($1,$2,$3,$4::jsonb,$5,$6::jsonb,$7, CASE WHEN $8 THEN now() END, now())
       ON CONFLICT (provider) DO UPDATE SET
         model = EXCLUDED.model,
         status_code = EXCLUDED.status_code,
         buckets = CASE WHEN jsonb_array_length(EXCLUDED.buckets) > 0 THEN EXCLUDED.buckets ELSE provider_rate_limits.buckets END,
         retry_after_s = EXCLUDED.retry_after_s,
         quota = COALESCE(EXCLUDED.quota, CASE WHEN $8 THEN NULL ELSE provider_rate_limits.quota END),
         last_error = EXCLUDED.last_error,
         last_429_at = COALESCE(EXCLUDED.last_429_at, provider_rate_limits.last_429_at),
         captured_at = now()`,
      [provider, model, status, JSON.stringify(snap?.buckets ?? []), snap?.retryAfterSec ?? null, snap?.quota ? JSON.stringify(snap.quota) : null,
        status >= 400 ? (errorMessage ?? `HTTP ${status}`).slice(0, 500) : null, is429],
    );
  } catch (e) {
    console.error("[rate-limits] save failed", (e as Error).message);
  }
}
