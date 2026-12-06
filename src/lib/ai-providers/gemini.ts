import { errorText, readSse } from "./sse";
import { ProviderError, type GenerateParams, type GenerateResult } from "./types";

export async function generateGemini(p: GenerateParams, signal: AbortSignal): Promise<GenerateResult> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(p.model)}:streamGenerateContent?alt=sse`;
  const res = await fetch(url, {
    method: "POST",
    signal,
    headers: { "content-type": "application/json", "x-goog-api-key": p.apiKey },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: p.system }] },
      contents: p.messages.map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [...(m.images ?? []).map((i) => ({ inline_data: { mime_type: i.mimeType, data: i.base64 } })), { text: m.content || " " }],
      })),
      generationConfig: { temperature: p.temperature, maxOutputTokens: p.maxTokens },
    }),
  });
  if (!res.ok || !res.body) {
    const msg = await errorText(res);
    await p.onResponse?.(res.headers, res.status, msg);
    throw new ProviderError("gemini", `Gemini ${res.status}: ${msg}`, res.status, res.status === 429 || res.status >= 500);
  }
  await p.onResponse?.(res.headers, res.status);
  let text = "", inputTokens = 0, outputTokens = 0, truncated = false;
  for await (const data of readSse(res.body)) {
    let ev: any;
    try { ev = JSON.parse(data); } catch { continue; }
    if (ev.error) throw new ProviderError("gemini", ev.error.message ?? "stream error", undefined, true);
    if (ev.candidates?.[0]?.finishReason === "MAX_TOKENS") truncated = true;
    const parts = ev.candidates?.[0]?.content?.parts ?? [];
    for (const part of parts) {
      if (part.text && !part.thought) { text += part.text; p.onToken?.(part.text); }
    }
    if (ev.usageMetadata) {
      inputTokens = ev.usageMetadata.promptTokenCount ?? inputTokens;
      outputTokens = ev.usageMetadata.candidatesTokenCount ?? outputTokens;
    }
  }
  return { text, inputTokens, outputTokens, truncated };
}
