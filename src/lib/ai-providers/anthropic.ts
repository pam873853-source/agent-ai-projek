import { errorText, readSse } from "./sse";
import { ProviderError, type GenerateParams, type GenerateResult } from "./types";

export async function generateAnthropic(p: GenerateParams, signal: AbortSignal): Promise<GenerateResult> {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    signal,
    headers: { "content-type": "application/json", "x-api-key": p.apiKey, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({
      model: p.model,
      system: p.system,
      max_tokens: p.maxTokens,
      temperature: p.temperature,
      stream: true,
      messages: p.messages.map((m) => ({
        role: m.role,
        content: [
          ...(m.images ?? []).map((img) => ({ type: "image", source: { type: "base64", media_type: img.mimeType, data: img.base64 } })),
          { type: "text", text: m.content || " " },
        ],
      })),
    }),
  });
  if (!res.ok || !res.body) {
    const msg = await errorText(res);
    await p.onResponse?.(res.headers, res.status, msg);
    throw new ProviderError("anthropic", `Anthropic ${res.status}: ${msg}`, res.status, res.status === 429 || res.status >= 500);
  }
  await p.onResponse?.(res.headers, res.status);
  let text = "", inputTokens = 0, outputTokens = 0, truncated = false;
  for await (const data of readSse(res.body)) {
    let ev: any;
    try { ev = JSON.parse(data); } catch { continue; }
    if (ev.type === "message_start") inputTokens = ev.message?.usage?.input_tokens ?? 0;
    else if (ev.type === "content_block_delta" && ev.delta?.type === "text_delta") {
      text += ev.delta.text;
      p.onToken?.(ev.delta.text);
    } else if (ev.type === "message_delta") {
      outputTokens = ev.usage?.output_tokens ?? outputTokens;
      if (ev.delta?.stop_reason === "max_tokens") truncated = true;
    }
    else if (ev.type === "error") throw new ProviderError("anthropic", ev.error?.message ?? "Anthropic stream error", undefined, true);
  }
  return { text, inputTokens, outputTokens, truncated };
}
