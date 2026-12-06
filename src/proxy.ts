import { NextResponse, type NextRequest } from "next/server";
import { HUMAN_COOKIE, humanGateEnabled, verifyHumanPass } from "@/lib/security/human-pass";

const SESSION_COOKIE = "agentai_session";
const PROTECTED = ["/dashboard", "/workers", "/workspace", "/projects", "/files", "/history", "/usage", "/github", "/settings", "/docs-app", "/change-password"];
// halaman/aset yang tidak boleh terkunci gerbang (halaman verifikasi itu sendiri, maintenance, metadata, ikon)
const GATE_EXEMPT = /^\/(verify|maintenance)(\/|$)|^\/(robots\.txt|sitemap\.xml|manifest\.webmanifest|favicon\.ico|icon[^/]*|apple-icon[^/]*|opengraph-image[^/]*)$/;
const ADMIN_PAGES = /^\/admin(?!\/login)(\/|$)/;

/**
 * Edge-level guard:
 * 1. CSRF — state-changing /api requests must come from the same origin (cookies are SameSite=Lax + HttpOnly).
 * 2. Gerbang anti-bot Cloudflare Turnstile — setiap halaman (termasuk landing page) butuh cookie
 *    "human pass" yang valid; bila belum ada, pengunjung diarahkan ke /verify terlebih dahulu.
 * 3. Fast redirect to /login for protected pages when there is no session cookie (real validation happens server-side).
 */
export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const method = req.method.toUpperCase();

  if (pathname.startsWith("/api/") && !["GET", "HEAD", "OPTIONS"].includes(method)) {
    const origin = req.headers.get("origin");
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    const allowed = new Set([host && `https://${host}`, host && `http://${host}`, process.env.APP_URL?.replace(/\/$/, ""), "https://agent-ai-projek.vercel.app"].filter(Boolean));
    if (!origin || !allowed.has(origin)) {
      return NextResponse.json({ error: "CSRF check failed (origin tidak valid)" }, { status: 403 });
    }
  }

  if (humanGateEnabled() && (method === "GET" || method === "HEAD") && !pathname.startsWith("/api/") && !GATE_EXEMPT.test(pathname)) {
    const ua = (req.headers.get("user-agent") ?? "").slice(0, 300);
    if (!(await verifyHumanPass(req.cookies.get(HUMAN_COOKIE)?.value, ua))) {
      const url = req.nextUrl.clone();
      url.pathname = "/verify";
      url.search = "";
      if (pathname !== "/" || req.nextUrl.search) url.searchParams.set("next", pathname + req.nextUrl.search);
      const res = NextResponse.redirect(url);
      res.headers.set("Cache-Control", "no-store");
      return res;
    }
  }

  const hasSession = req.cookies.has(SESSION_COOKIE);
  if (!hasSession && (PROTECTED.some((p) => pathname === p || pathname.startsWith(`${p}/`)) || ADMIN_PAGES.test(pathname))) {
    const url = req.nextUrl.clone();
    url.pathname = ADMIN_PAGES.test(pathname) ? "/admin/login" : "/login";
    url.searchParams.set("next", pathname + req.nextUrl.search);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|models|textures|icons|images).*)"],
};
