import "server-only";
import { PROVIDER_META, type ProviderId } from "@/config/providers";
import { ProviderError } from "./types";

/** One model as returned live by a provider's "list models" endpoint. */
export interface ProviderModel {
  id: string;
  name: string;
  /** true = model bisa dipakai tanpa biaya (OpenRouter ":free"/harga 0, atau free tier Groq/Gemini). */
  free: boolean;
  /** "free" = gratis penuh, "free-tier" = gratis dengan kuota harian provider, "paid" = berbayar. */
  pricing: "free" | "free-tier" | "paid" | "unknown";
  contextLength?: number;
  /** harga per 1 juta token (USD) jika provider memberikannya */
  promptPrice?: number;
  completionPrice?: number;
  description?: string;
  vision?: boolean;
}

const TTL_MS = 60_000;
const cache = new Map<string, { at: number; models: ProviderModel[] }>();

const perMillion = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n * 1_000_000 * 1000) / 1000 : undefined;
};

async function getJson(url: string, headers: Record<string, string>, provider: ProviderId) {
  const res = await fetch(url, { headers, cache: "no-store", signal: AbortSignal.timeout(15_000) });
  if (!res.ok) {
    let msg = res.statusText;
    try { const d = await res.json(); msg = d?.error?.message ?? d?.error ?? d?.message ?? msg; } catch {}
    throw new ProviderError(provider, `${PROVIDER_META[provider].label} ${res.status}: ${typeof msg === "string" ? msg : JSON.stringify(msg)}`, res.status);
  }
  return res.json() as Promise<any>;
}

async function fetchOpenRouter(key: string): Promise<ProviderModel[]> {
  const d = await getJson("https://openrouter.ai/api/v1/models", { authorization: `Bearer ${key}` }, "openrouter");
  return (d.data ?? []).map((m: any): ProviderModel => {
    const prompt = Number(m.pricing?.prompt ?? NaN);
    const completion = Number(m.pricing?.completion ?? NaN);
    const free = String(m.id).endsWith(":free") || (prompt === 0 && completion === 0);
    return {
      id: m.id, name: m.name ?? m.id, free, pricing: free ? "free" : Number.isFinite(prompt) ? "paid" : "unknown",
      contextLength: m.context_length ?? m.top_provider?.context_length, promptPrice: perMillion(m.pricing?.prompt), completionPrice: perMillion(m.pricing?.completion),
      description: typeof m.description === "string" ? m.description.slice(0, 240) : undefined,
      vision: Array.isArray(m.architecture?.input_modalities) ? m.architecture.input_modalities.includes("image") : undefined,
    };
  });
}

async function fetchOpenAI(key: string): Promise<ProviderModel[]> {
  const d = await getJson("https://api.openai.com/v1/models", { authorization: `Bearer ${key}` }, "openai");
  const chat = /^(gpt-|o\d|chatgpt-)/;
  const skip = /(audio|realtime|transcribe|tts|image|embedding|moderation|search|whisper|dall-e)/;
  return (d.data ?? [])
    .filter((m: any) => chat.test(m.id) && !skip.test(m.id))
    .map((m: any): ProviderModel => ({ id: m.id, name: m.id, free: false, pricing: "paid" }));
}

async function fetchGroq(key: string): Promise<ProviderModel[]> {
  const d = await getJson("https://api.groq.com/openai/v1/models", { authorization: `Bearer ${key}` }, "groq");
  return (d.data ?? [])
    .filter((m: any) => m.active !== false && !/(whisper|tts|playai|guard)/i.test(m.id))
    // Groq punya free tier untuk semua model chat (dengan limit RPM/TPD)
    .map((m: any): ProviderModel => ({ id: m.id, name: m.id, free: true, pricing: "free-tier", contextLength: m.context_window, description: m.owned_by ? `oleh ${m.owned_by}` : undefined }));
}

async function fetchGemini(key: string): Promise<ProviderModel[]> {
  const out: ProviderModel[] = [];
  let pageToken = "";
  for (let i = 0; i < 5; i++) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000${pageToken ? `&pageToken=${pageToken}` : ""}`;
    const d = await getJson(url, { "x-goog-api-key": key }, "gemini");
    for (const m of d.models ?? []) {
      if (!m.supportedGenerationMethods?.includes("generateContent")) continue;
      const id = String(m.name).replace(/^models\//, "");
      if (/(embedding|aqa|imagen|veo|tts|image-generation)/i.test(id)) continue;
      // Gemini API (AI Studio) menyediakan free tier untuk model flash/flash-lite & gemma
      const freeTier = /(flash|gemma)/i.test(id);
      out.push({ id, name: m.displayName ?? id, free: freeTier, pricing: freeTier ? "free-tier" : "paid", contextLength: m.inputTokenLimit, description: m.description?.slice(0, 240), vision: true });
    }
    pageToken = d.nextPageToken ?? "";
    if (!pageToken) break;
  }
  return out;
}

async function fetchAnthropic(key: string): Promise<ProviderModel[]> {
  const out: ProviderModel[] = [];
  let after = "";
  for (let i = 0; i < 5; i++) {
    const d = await getJson(`https://api.anthropic.com/v1/models?limit=1000${after ? `&after_id=${after}` : ""}`, { "x-api-key": key, "anthropic-version": "2023-06-01" }, "anthropic");
    for (const m of d.data ?? []) out.push({ id: m.id, name: m.display_name ?? m.id, free: false, pricing: "paid", vision: true });
    if (!d.has_more || !d.last_id) break;
    after = d.last_id;
  }
  return out;
}

const FETCHERS: Record<ProviderId, (key: string) => Promise<ProviderModel[]>> = {
  openrouter: fetchOpenRouter, openai: fetchOpenAI, groq: fetchGroq, gemini: fetchGemini, anthropic: fetchAnthropic,
};

/** Fetches the live model list of a provider using its API key (cached 60 s per provider+key). */
export async function listProviderModels(provider: ProviderId, key: string, opts: { refresh?: boolean } = {}) {
  const ck = `${provider}:${key.slice(-8)}`;
  const hit = cache.get(ck);
  if (hit && !opts.refresh && Date.now() - hit.at < TTL_MS) return { models: hit.models, fetchedAt: hit.at, cached: true };
  const models = (await FETCHERS[provider](key)).sort((a, b) => Number(b.free) - Number(a.free) || a.name.localeCompare(b.name));
  const at = Date.now();
  cache.set(ck, { at, models });
  return { models, fetchedAt: at, cached: false };
}
