import "server-only";
import type { ProviderId } from "@/config/providers";
import { generateAnthropic } from "./anthropic";
import { generateGemini } from "./gemini";
import { generateOpenAICompatible } from "./openai-compatible";
import { ProviderError, type GenerateParams, type GenerateResult } from "./types";

export * from "./types";

/** Calls a provider with a hard timeout. Streaming tokens are forwarded through onToken. */
export async function generate(p: GenerateParams): Promise<GenerateResult> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(new Error("timeout")), p.timeoutMs);
  const onAbort = () => ctrl.abort(new Error("aborted"));
  p.signal?.addEventListener("abort", onAbort);
  try {
    const impl: Record<ProviderId, typeof generateAnthropic> = {
      anthropic: generateAnthropic,
      gemini: generateGemini,
      openai: generateOpenAICompatible,
      groq: generateOpenAICompatible,
      openrouter: generateOpenAICompatible,
    };
    return await impl[p.provider](p, ctrl.signal);
  } catch (e) {
    if (e instanceof ProviderError) throw e;
    if (ctrl.signal.aborted) throw new ProviderError(p.provider, `Timeout setelah ${Math.round(p.timeoutMs / 1000)} detik`, undefined, true);
    throw new ProviderError(p.provider, `Gagal menghubungi ${p.provider}: ${(e as Error).message}`, undefined, true);
  } finally {
    clearTimeout(timer);
    p.signal?.removeEventListener("abort", onAbort);
  }
}
