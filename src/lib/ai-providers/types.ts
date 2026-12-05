import type { ProviderId } from "@/config/providers";

export interface ImagePart { mimeType: string; base64: string }
export interface ChatMessage { role: "user" | "assistant"; content: string; images?: ImagePart[] }

export interface GenerateParams {
  provider: ProviderId;
  model: string;
  apiKey: string;
  system: string;
  messages: ChatMessage[];
  temperature: number;
  maxTokens: number;
  timeoutMs: number;
  signal?: AbortSignal;
  onToken?: (text: string) => void;
}

export interface GenerateResult { text: string; inputTokens: number; outputTokens: number }

export class ProviderError extends Error {
  constructor(public provider: ProviderId, message: string, public status?: number, public retryable = false) {
    super(message);
  }
}
