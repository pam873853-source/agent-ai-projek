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
  /** Called with the raw HTTP response headers so real rate-limit numbers can be recorded. */
  onResponse?: (headers: Headers, status: number, errorMessage?: string) => Promise<void>;
}

export interface GenerateResult {
  text: string; inputTokens: number; outputTokens: number;
  /** true when the provider stopped because the output-token limit was reached (answer is cut off) */
  truncated?: boolean;
}

export class ProviderError extends Error {
  constructor(public provider: ProviderId, message: string, public status?: number, public retryable = false) {
    super(message);
  }
}
