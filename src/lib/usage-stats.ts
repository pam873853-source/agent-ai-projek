import "server-only";
import { PROVIDER_META, PROVIDERS, type ProviderId } from "@/config/providers";
import type { SessionUser } from "@/lib/auth";
import { query } from "@/lib/db";
import { getProviderKey, providerStatuses } from "@/lib/ai-providers/keys";
import type { LimitBucket } from "@/lib/ai-providers/rate-limit-parse";
import { readRateLimits } from "@/lib/ai-providers/rate-limits";

export interface OpenRouterKeyInfo {
  label: string | null; limit: number | null; limitRemaining: number | null; limitReset: string | null;
  usage: number | null; usageDaily: number | null; usageWeekly: number | null; usageMonthly: number | null;
  isFreeTier: boolean | null; totalCredits: number | null; totalUsage: number | null; fetchedAt: string; error: string | null;
}

export interface ProviderLimitView {
  provider: ProviderId; label: string; configured: boolean; source: "database" | "env" | null; hint: string | null;
  model: string | null; statusCode: number | null; buckets: LimitBucket[]; retryAfterSec: number | null;
  quota: { metric: string | null; limit: number | null; model: string | null } | null;
  lastError: string | null; last429At: string | null; capturedAt: string | null;
  tokensLastMinute: number; requestsLastMinute: number; tokensToday: number; requestsToday: number;
  openrouter?: OpenRouterKeyInfo | null;
}

let orCache: { at: number; data: OpenRouterKeyInfo } | null = null;

/** Live key/credit info from OpenRouter's own API (cached 15s per server instance to respect their limits). */
async function fetchOpenRouterInfo(): Promise<OpenRouterKeyInfo | null> {
  if (orCache && Date.now() - orCache.at < 15_000) return orCache.data;
  const key = await getProviderKey("openrouter");
  if (!key) return null;
  const headers = { authorization: `Bearer ${key}` };
  const base: OpenRouterKeyInfo = { label: null, limit: null, limitRemaining: null, limitReset: null, usage: null, usageDaily: null, usageWeekly: null, usageMonthly: null, isFreeTier: null, totalCredits: null, totalUsage: null, fetchedAt: new Date().toISOString(), error: null };
  try {
    const [k, c] = await Promise.all([
      fetch("https://openrouter.ai/api/v1/key", { headers, signal: AbortSignal.timeout(8000), cache: "no-store" }),
      fetch("https://openrouter.ai/api/v1/credits", { headers, signal: AbortSignal.timeout(8000), cache: "no-store" }).catch(() => null),
    ]);
    if (!k.ok) {
      const t = await k.text();
      let msg = t.slice(0, 200);
      try { const j = JSON.parse(t); msg = j?.error?.message ?? j?.message ?? msg; } catch {}
      base.error = `OpenRouter ${k.status}: ${msg}`;
    }
    else {
      const d = (await k.json())?.data ?? {};
      Object.assign(base, {
        label: d.label ?? null, limit: d.limit ?? null, limitRemaining: d.limit_remaining ?? null, limitReset: d.limit_reset ?? null,
        usage: d.usage ?? null, usageDaily: d.usage_daily ?? null, usageWeekly: d.usage_weekly ?? null, usageMonthly: d.usage_monthly ?? null,
        isFreeTier: typeof d.is_free_tier === "boolean" ? d.is_free_tier : null,
      });
    }
    if (c?.ok) {
      const d = (await c.json())?.data ?? {};
      base.totalCredits = d.total_credits ?? null; base.totalUsage = d.total_usage ?? null;
    }
  } catch (e) {
    base.error = `Gagal menghubungi OpenRouter: ${(e as Error).message}`;
  }
  orCache = { at: Date.now(), data: base };
  return base;
}

export async function getUsageSnapshot(user: SessionUser) {
  const admin = user.role === "ADMIN";
  // Provider limits are account-wide (one key per provider). Token usage is scoped: admin = all users, user = own.
  const scope = admin ? "TRUE" : "user_id = $1";
  const args = admin ? [] : [user.id];
  const [statuses, limits, perProvider, totals, hourly, byAgent, recent, orInfo] = await Promise.all([
    providerStatuses(),
    readRateLimits<{ provider: ProviderId; model: string | null; status_code: number | null; buckets: LimitBucket[]; retry_after_s: number | null; quota: any; last_error: string | null; last_429_at: Date | null; captured_at: Date }>(),
    // per-provider live counters are account-wide (they consume the same limit)
    query<{ provider: ProviderId; t_min: string; r_min: string; t_day: string; r_day: string }>(
      `SELECT provider,
              coalesce(sum(input_tokens + output_tokens) FILTER (WHERE created_at > now() - interval '60 seconds'),0) AS t_min,
              count(*) FILTER (WHERE created_at > now() - interval '60 seconds') AS r_min,
              coalesce(sum(input_tokens + output_tokens) FILTER (WHERE created_at >= date_trunc('day', now())),0) AS t_day,
              count(*) FILTER (WHERE created_at >= date_trunc('day', now())) AS r_day
         FROM api_usage WHERE created_at > now() - interval '2 days' GROUP BY provider`),
    query<Record<string, string>>(
      `SELECT
         coalesce(sum(input_tokens) FILTER (WHERE created_at >= date_trunc('day', now())),0) AS in_today,
         coalesce(sum(output_tokens) FILTER (WHERE created_at >= date_trunc('day', now())),0) AS out_today,
         count(*) FILTER (WHERE created_at >= date_trunc('day', now())) AS req_today,
         count(*) FILTER (WHERE created_at >= date_trunc('day', now()) AND NOT success) AS err_today,
         coalesce(sum(input_tokens + output_tokens) FILTER (WHERE created_at > now() - interval '60 seconds'),0) AS tok_min,
         coalesce(sum(input_tokens + output_tokens),0) AS tok_30d,
         count(*) AS req_30d
       FROM api_usage WHERE created_at > now() - interval '30 days' AND ${scope}`, args),
    query<{ h: Date; tokens: string; requests: string }>(
      `SELECT date_trunc('hour', created_at) AS h, coalesce(sum(input_tokens + output_tokens),0) AS tokens, count(*) AS requests
         FROM api_usage WHERE created_at > now() - interval '24 hours' AND ${scope} GROUP BY 1 ORDER BY 1`, args),
    query<{ agent_id: string | null; requests: string; input_tokens: string; output_tokens: string }>(
      `SELECT agent_id, count(*) AS requests, coalesce(sum(input_tokens),0) AS input_tokens, coalesce(sum(output_tokens),0) AS output_tokens
         FROM api_usage WHERE created_at >= date_trunc('day', now()) AND ${scope} GROUP BY agent_id ORDER BY 3 DESC`, args),
    query<{ id: string; agent_id: string | null; provider: string; model: string; input_tokens: number; output_tokens: number; latency_ms: number; success: boolean; error: string | null; created_at: Date }>(
      `SELECT id, agent_id, provider, model, input_tokens, output_tokens, latency_ms, success, left(error, 200) AS error, created_at
         FROM api_usage WHERE ${scope} ORDER BY id DESC LIMIT 15`, args),
    admin ? fetchOpenRouterInfo() : Promise.resolve(null),
  ]);

  const lim = new Map(limits.map((l) => [l.provider, l]));
  const pp = new Map(perProvider.map((p) => [p.provider, p]));
  const providers: ProviderLimitView[] = PROVIDERS.map((id) => {
    const st = statuses.find((s) => s.provider === id)!;
    const l = lim.get(id);
    const c = pp.get(id);
    return {
      provider: id, label: PROVIDER_META[id].label, configured: st.configured, source: admin ? st.source : null, hint: admin ? st.hint : null,
      model: l?.model ?? null, statusCode: l?.status_code ?? null, buckets: l?.buckets ?? [], retryAfterSec: l?.retry_after_s ?? null,
      quota: l?.quota ?? null, lastError: admin ? (l?.last_error ?? null) : null,
      last429At: l?.last_429_at ? new Date(l.last_429_at).toISOString() : null, capturedAt: l ? new Date(l.captured_at).toISOString() : null,
      tokensLastMinute: Number(c?.t_min ?? 0), requestsLastMinute: Number(c?.r_min ?? 0), tokensToday: Number(c?.t_day ?? 0), requestsToday: Number(c?.r_day ?? 0),
      ...(id === "openrouter" ? { openrouter: orInfo } : {}),
    };
  });

  // build a complete 24-slot hourly series (empty hours are real zeros, not filler)
  const byHour = new Map(hourly.map((h) => [new Date(h.h).getTime(), h]));
  const nowHour = new Date(); nowHour.setMinutes(0, 0, 0);
  const series = Array.from({ length: 24 }, (_, i) => {
    const t = nowHour.getTime() - (23 - i) * 3_600_000;
    const r = byHour.get(t);
    return { hour: new Date(t).toISOString(), tokens: Number(r?.tokens ?? 0), requests: Number(r?.requests ?? 0) };
  });

  const t = totals[0] ?? {};
  return {
    scope: admin ? "all" : "self",
    serverTime: new Date().toISOString(),
    totals: {
      inputToday: Number(t.in_today ?? 0), outputToday: Number(t.out_today ?? 0), requestsToday: Number(t.req_today ?? 0), errorsToday: Number(t.err_today ?? 0),
      tokensLastMinute: Number(t.tok_min ?? 0), tokens30d: Number(t.tok_30d ?? 0), requests30d: Number(t.req_30d ?? 0),
    },
    providers,
    hourly: series,
    byAgent: byAgent.map((a) => ({ agentId: a.agent_id, requests: Number(a.requests), inputTokens: Number(a.input_tokens), outputTokens: Number(a.output_tokens) })),
    recent: recent.map((r) => ({ ...r, id: String(r.id), created_at: new Date(r.created_at).toISOString() })),
  };
}
export type UsageSnapshot = Awaited<ReturnType<typeof getUsageSnapshot>>;
