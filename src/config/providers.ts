export const PROVIDERS = ["anthropic", "openai", "gemini", "groq", "openrouter"] as const;
export type ProviderId = (typeof PROVIDERS)[number];

export const PROVIDER_META: Record<ProviderId, { label: string; envKey: string; docs: string; models: string[] }> = {
  anthropic: { label: "Anthropic Claude", envKey: "ANTHROPIC_API_KEY", docs: "https://console.anthropic.com/settings/keys", models: ["claude-sonnet-4-5", "claude-opus-4-1", "claude-haiku-4-5"] },
  openai: { label: "OpenAI", envKey: "OPENAI_API_KEY", docs: "https://platform.openai.com/api-keys", models: ["gpt-4.1", "gpt-4.1-mini", "gpt-4o", "gpt-5", "gpt-5-mini"] },
  gemini: { label: "Google Gemini", envKey: "GEMINI_API_KEY", docs: "https://aistudio.google.com/app/apikey", models: ["gemini-2.5-flash", "gemini-2.5-pro"] },
  groq: { label: "Groq", envKey: "GROQ_API_KEY", docs: "https://console.groq.com/keys", models: ["llama-3.3-70b-versatile", "openai/gpt-oss-120b", "llama-3.1-8b-instant"] },
  openrouter: { label: "OpenRouter", envKey: "OPENROUTER_API_KEY", docs: "https://openrouter.ai/keys", models: ["openai/gpt-4.1-mini", "anthropic/claude-sonnet-4.5", "google/gemini-2.5-flash", "meta-llama/llama-3.3-70b-instruct"] },
};
