import { describe, expect, it } from "vitest";
import { parseDuration, parseRateLimitHeaders } from "@/lib/ai-providers/rate-limit-parse";

const NOW = Date.parse("2026-01-01T00:00:00Z");

describe("rate-limit header parsing", () => {
  it("parses OpenAI/Groq durations", () => {
    expect(parseDuration("1s")).toBe(1000);
    expect(parseDuration("6m0s")).toBe(360000);
    expect(parseDuration("20ms")).toBe(20);
    expect(parseDuration("1h2m3.5s")).toBe(3723500);
    expect(parseDuration("7.66s")).toBeCloseTo(7660);
    expect(parseDuration("")).toBeNull();
  });

  it("reads OpenAI headers", () => {
    const h = new Headers({
      "x-ratelimit-limit-requests": "500", "x-ratelimit-remaining-requests": "499", "x-ratelimit-reset-requests": "120ms",
      "x-ratelimit-limit-tokens": "30000", "x-ratelimit-remaining-tokens": "29950", "x-ratelimit-reset-tokens": "100ms",
    });
    const s = parseRateLimitHeaders("openai", h, undefined, NOW)!;
    expect(s.buckets).toEqual([
      { kind: "requests", limit: 500, remaining: 499, resetAt: new Date(NOW + 120).toISOString() },
      { kind: "tokens", limit: 30000, remaining: 29950, resetAt: new Date(NOW + 100).toISOString() },
    ]);
  });

  it("reads Anthropic headers", () => {
    const h = new Headers({
      "anthropic-ratelimit-requests-limit": "50", "anthropic-ratelimit-requests-remaining": "49", "anthropic-ratelimit-requests-reset": "2026-01-01T00:00:30Z",
      "anthropic-ratelimit-input-tokens-limit": "30000", "anthropic-ratelimit-input-tokens-remaining": "29000", "anthropic-ratelimit-input-tokens-reset": "2026-01-01T00:00:02Z",
    });
    const s = parseRateLimitHeaders("anthropic", h, undefined, NOW)!;
    expect(s.buckets.map((b) => b.kind)).toEqual(["requests", "input_tokens"]);
    expect(s.buckets[1]).toMatchObject({ limit: 30000, remaining: 29000, resetAt: "2026-01-01T00:00:02.000Z" });
  });

  it("returns null when the response has no limit info (never invents numbers)", () => {
    expect(parseRateLimitHeaders("openai", new Headers({ "content-type": "application/json" }))).toBeNull();
    expect(parseRateLimitHeaders("gemini", new Headers())).toBeNull();
  });

  it("reads Gemini quota from a 429 error message", () => {
    const msg = "You exceeded your current quota. Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 10, model: gemini-2.5-flash Please retry in 41.3s.";
    const s = parseRateLimitHeaders("gemini", new Headers(), msg)!;
    expect(s.quota).toEqual({ metric: "generativelanguage.googleapis.com/generate_content_free_tier_requests", limit: 10, model: "gemini-2.5-flash" });
    expect(s.retryAfterSec).toBe(42);
  });
});
