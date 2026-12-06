import type { ProviderId } from "@/config/providers";
import { errorText, readSse } from "./sse";
import { ProviderError, type GenerateParams, type GenerateResult } from "./types";

const BASE: Partial<Record<ProviderId, string>> = {
  openai: "https://api.openai.com/v1",
  groq: "https://api.groq.com/openai/v1",
  openrouter: "https://openrouter.ai/api/v1",
};

export async function generateOpenAICompatible(p: GenerateParams, signal: AbortSignal): Promise<GenerateResult> {
  const base = BASE[p.provider];
  if (!base) throw new ProviderError(p.provider, "Provider tidak didukung");
  const messages = [
    { role: "system", content: p.system },
    ...p.messages.map((m) =>
      m.images?.length
        ? { role: m.role, content: [{ type: "text", text: m.content }, ...m.images.map((i) => ({ type: "image_url", image_url: { url: `data:${i.mimeType};base64,${i.base64}` } }))] }
        : { role: m.role, content: m.content },
    ),
  ];
  const headers: Record<string, string> = { "content-type": "application/json", authorization: `Bearer ${p.apiKey}` };
  if (p.provider === "openrouter") {
    headers["HTTP-Referer"] = process.env.APP_URL ?? "http://localhost:3000";
    headers["X-Title"] = "AGENT AI - 6 PEKERJA";
  }

  const send = async (withTemperature: boolean) => {
    const body: Record<string, unknown> = { model: p.model, messages, stream: true };
    if (p.provider === "openai") {
      body.max_completion_tokens = p.maxTokens;
      body.stream_options = { include_usage: true };
    } else {
      body.max_tokens = p.maxTokens;
      if (p.provider === "openrouter") body.usage = { include: true };
    }
    if (withTemperature) body.temperature = p.temperature;
    return fetch(`${base}/chat/completions`, { method: "POST", signal, headers, body: JSON.stringify(body) });
  };

  let res = await send(true);
  if (res.status === 400) {
    const msg = await errorText(res.clone());
    // some reasoning models only accept the default temperature
    if (/temperature/i.test(msg)) res = await send(false);
  }
  if (!res.ok || !res.body) {
    const msg = await errorText(res);
    await p.onResponse?.(res.headers, res.status, msg);
    throw new ProviderError(p.provider, `${p.provider} ${res.status}: ${msg}`, res.status, res.status === 429 || res.status >= 500);
  }
  await p.onResponse?.(res.headers, res.status);
  let text = "", inputTokens = 0, outputTokens = 0, truncated = false;
  for await (const data of readSse(res.body)) {
    if (data === "[DONE]") break;
    let ev: any;
    try { ev = JSON.parse(data); } catch { continue; }
    if (ev.error) throw new ProviderError(p.provider, ev.error.message ?? "stream error", undefined, true);
    const delta = ev.choices?.[0]?.delta?.content;
    if (delta) { text += delta; p.onToken?.(delta); }
    if (ev.choices?.[0]?.finish_reason === "length") truncated = true;
    const usage = ev.usage ?? ev.x_groq?.usage;
    if (usage) { inputTokens = usage.prompt_tokens ?? inputTokens; outputTokens = usage.completion_tokens ?? outputTokens; }
  }
  return { text, inputTokens, outputTokens, truncated };
}
