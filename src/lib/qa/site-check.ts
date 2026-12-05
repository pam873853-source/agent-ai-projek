import "server-only";
import { safeFetch } from "@/lib/security/ssrf";

export interface SiteCheck {
  url: string; finalUrl: string; status: number; ok: boolean; timeMs: number; bytes: number;
  title: string | null; hasViewport: boolean; hasDescription: boolean; lang: string | null; h1Count: number;
  imagesWithoutAlt: number; links: { url: string; status: number | string }[];
  securityHeaders: Record<string, boolean>; forms: number; scripts: number; browser?: { consoleErrors: string[]; loadMs: number } | null; error?: string;
}

/** Real HTTP-level website test (SSRF-protected). Optional Playwright run when PLAYWRIGHT_ENABLED=true. */
export async function checkWebsite(url: string): Promise<SiteCheck> {
  const started = Date.now();
  const { res, url: finalUrl } = await safeFetch(url, { headers: { "user-agent": "AgentAI-Dimas-QA/1.0" }, signal: AbortSignal.timeout(15000) });
  const html = (await res.text()).slice(0, 2_000_000);
  const timeMs = Date.now() - started;
  const pick = (re: RegExp) => html.match(re)?.[1]?.trim() ?? null;
  const imgs = html.match(/<img\b[^>]*>/gi) ?? [];
  const hrefs = [...html.matchAll(/<a\b[^>]*href=["']([^"'#]+)["']/gi)].map((m) => m[1]);
  const sameOrigin = [...new Set(hrefs.map((h) => { try { return new URL(h, finalUrl); } catch { return null; } })
    .filter((u): u is URL => !!u && u.origin === new URL(finalUrl).origin).map((u) => u.toString()))].slice(0, 8);
  const links = await Promise.all(sameOrigin.map(async (l) => {
    try { const r = await safeFetch(l, { method: "GET", signal: AbortSignal.timeout(8000) }); return { url: l, status: r.res.status }; }
    catch (e) { return { url: l, status: (e as Error).message.slice(0, 60) }; }
  }));
  const h = res.headers;
  let browser: SiteCheck["browser"] = null;
  if (process.env.PLAYWRIGHT_ENABLED === "true") browser = await browserCheck(finalUrl).catch(() => null);
  return {
    url, finalUrl, status: res.status, ok: res.ok, timeMs, bytes: html.length,
    title: pick(/<title[^>]*>([^<]*)<\/title>/i), hasViewport: /<meta[^>]+name=["']viewport/i.test(html),
    hasDescription: /<meta[^>]+name=["']description/i.test(html), lang: pick(/<html[^>]*\blang=["']([^"']+)/i),
    h1Count: (html.match(/<h1\b/gi) ?? []).length, imagesWithoutAlt: imgs.filter((i) => !/\balt=/i.test(i)).length,
    links, forms: (html.match(/<form\b/gi) ?? []).length, scripts: (html.match(/<script\b/gi) ?? []).length,
    securityHeaders: {
      "strict-transport-security": h.has("strict-transport-security"), "content-security-policy": h.has("content-security-policy"),
      "x-content-type-options": h.has("x-content-type-options"), "x-frame-options": h.has("x-frame-options") || /frame-ancestors/.test(h.get("content-security-policy") ?? ""),
      "referrer-policy": h.has("referrer-policy"),
    },
    browser,
  };
}

async function browserCheck(url: string) {
  const mod = "playwright";
  const pw = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ mod);
  const b = await pw.chromium.launch({ headless: true });
  try {
    const page = await b.newPage();
    const consoleErrors: string[] = [];
    page.on("console", (m: { type(): string; text(): string }) => m.type() === "error" && consoleErrors.push(m.text().slice(0, 200)));
    page.on("pageerror", (e: Error) => consoleErrors.push(e.message.slice(0, 200)));
    const t = Date.now();
    await page.goto(url, { waitUntil: "load", timeout: 20000 });
    return { consoleErrors: consoleErrors.slice(0, 20), loadMs: Date.now() - t };
  } finally {
    await b.close();
  }
}
