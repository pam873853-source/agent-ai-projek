import type { ProviderId } from "@/config/providers";

export type LimitKind = "requests" | "tokens" | "input_tokens" | "output_tokens";

export interface LimitBucket {
  kind: LimitKind;
  limit: number | null;
  remaining: number | null;
  /** ISO time when the bucket resets (as reported by the provider). */
  resetAt: string | null;
}

export interface RateLimitSnapshot {
  buckets: LimitBucket[];
  retryAfterSec: number | null;
  /** Gemini only: quota info parsed from a 429 error body (Google has no rate-limit headers). */
  quota?: { metric: string | null; limit: number | null; model: string | null } | null;
}

const num = (v: string | null) => {
  if (v == null || v.trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/** Parses OpenAI/Groq style durations: "1s", "6m0s", "20ms", "1h2m3.5s", "2d". */
export function parseDuration(v: string | null): number | null {
  if (!v) return null;
  const s = v.trim();
  if (/^\d+(\.\d+)?$/.test(s)) return Number(s) * 1000;
  const re = /(\d+(?:\.\d+)?)(ms|d|h|m|s)/g;
  let total = 0, matched = false, m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    matched = true;
    const n = Number(m[1]);
    total += m[2] === "ms" ? n : m[2] === "s" ? n * 1000 : m[2] === "m" ? n * 60_000 : m[2] === "h" ? n * 3_600_000 : n * 86_400_000;
  }
  return matched ? total : null;
}

function resetFromDuration(v: string | null, now: number) {
  const ms = parseDuration(v);
  return ms == null ? null : new Date(now + ms).toISOString();
}

function resetFromDate(v: string | null) {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/**
 * Extracts the real rate-limit numbers the provider sent back in the HTTP response.
 * Returns null when the response carried no rate-limit information at all.
 */
export function parseRateLimitHeaders(provider: ProviderId, h: Headers, errorMessage?: string, now = Date.now()): RateLimitSnapshot | null {
  const buckets: LimitBucket[] = [];
  const push = (b: LimitBucket) => { if (b.limit != null || b.remaining != null) buckets.push(b); };

  if (provider === "anthropic") {
    for (const kind of ["requests", "tokens", "input_tokens", "output_tokens"] as const) {
      const k = kind.replace("_", "-");
      push({
        kind,
        limit: num(h.get(`anthropic-ratelimit-${k}-limit`)),
        remaining: num(h.get(`anthropic-ratelimit-${k}-remaining`)),
        resetAt: resetFromDate(h.get(`anthropic-ratelimit-${k}-reset`)),
      });
    }
  } else if (provider === "openai" || provider === "groq" || provider === "openrouter") {
    for (const kind of ["requests", "tokens"] as const) {
      const limit = num(h.get(`x-ratelimit-limit-${kind}`));
      const remaining = num(h.get(`x-ratelimit-remaining-${kind}`));
      const rawReset = h.get(`x-ratelimit-reset-${kind}`);
      // OpenRouter sends epoch milliseconds; OpenAI/Groq send durations like "6m0s".
      const resetAt = rawReset && /^\d{12,}$/.test(rawReset) ? new Date(Number(rawReset)).toISOString() : resetFromDuration(rawReset, now);
      push({ kind, limit, remaining, resetAt });
    }
    if (provider === "openrouter" && !buckets.length) {
      push({ kind: "requests", limit: num(h.get("x-ratelimit-limit")), remaining: num(h.get("x-ratelimit-remaining")), resetAt: (() => { const r = h.get("x-ratelimit-reset"); return r && /^\d+$/.test(r) ? new Date(Number(r) > 1e11 ? Number(r) : Number(r) * 1000).toISOString() : null; })() });
    }
  }

  const ra = h.get("retry-after");
  let retryAfterSec = ra ? (num(ra) ?? (resetFromDate(ra) ? Math.max(0, Math.round((new Date(ra).getTime() - now) / 1000)) : null)) : null;

  let quota: RateLimitSnapshot["quota"] = null;
  if (provider === "gemini" && errorMessage) {
    const metric = errorMessage.match(/metric:\s*([\w./-]+)/i)?.[1] ?? null;
    const limit = num(errorMessage.match(/limit:\s*(\d+)/i)?.[1] ?? null);
    const model = errorMessage.match(/model:\s*([\w.-]+)/i)?.[1] ?? null;
    const retry = errorMessage.match(/retry in\s*([\d.]+)\s*s/i)?.[1];
    if (retry && retryAfterSec == null) retryAfterSec = Math.ceil(Number(retry));
    if (metric || limit != null) quota = { metric, limit, model };
  }

  if (!buckets.length && retryAfterSec == null && !quota) return null;
  return { buckets, retryAfterSec, quota };
}
