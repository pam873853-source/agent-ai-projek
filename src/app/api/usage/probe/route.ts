import { z } from "zod";
import { route, json, readJson } from "@/lib/api";
import { one, query } from "@/lib/db";
import { generate } from "@/lib/ai-providers";
import { getProviderKey } from "@/lib/ai-providers/keys";
import { PROVIDER_META, PROVIDERS, type ProviderId } from "@/config/providers";
import { adminLog } from "@/lib/system";

export const maxDuration = 60;

/**
 * Admin-only "Cek limit sekarang": sends one minimal real request so the provider returns fresh
 * rate-limit headers. It costs a handful of tokens, which are recorded in api_usage like any other call.
 */
export const POST = route(async (req, { user }) => {
  const { provider } = z.object({ provider: z.enum(PROVIDERS) }).parse(await readJson(req));
  const key = await getProviderKey(provider as ProviderId);
  if (!key) return json({ status: "NOT_CONFIGURED", message: "API key belum diatur" });
  const cfg = await one<{ model: string }>(
    `SELECT model FROM agent_configs WHERE provider = $1 UNION ALL SELECT fallback_model FROM agent_configs WHERE fallback_provider = $1 AND fallback_model IS NOT NULL LIMIT 1`, [provider]);
  const model = cfg?.model ?? PROVIDER_META[provider as ProviderId].models[0];
  const t = Date.now();
  try {
    const r = await generate({ provider: provider as ProviderId, model, apiKey: key, system: "Reply with OK.", messages: [{ role: "user", content: "OK" }], temperature: 0, maxTokens: 16, timeoutMs: 30000 });
    await query(`INSERT INTO api_usage (user_id, provider, model, input_tokens, output_tokens, latency_ms, success) VALUES ($1,$2,$3,$4,$5,$6,true)`, [user.id, provider, model, r.inputTokens, r.outputTokens, Date.now() - t]);
    await adminLog(user.id, "usage.probe", provider, { model });
    return json({ status: "OK", model, inputTokens: r.inputTokens, outputTokens: r.outputTokens });
  } catch (e) {
    const message = (e as Error).message.slice(0, 400);
    await query(`INSERT INTO api_usage (user_id, provider, model, latency_ms, success, error) VALUES ($1,$2,$3,$4,false,$5)`, [user.id, provider, model, Date.now() - t, message]);
    return json({ status: "FAILED", model, message });
  }
}, { admin: true });
