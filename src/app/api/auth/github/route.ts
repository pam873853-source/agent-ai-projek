import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getCurrentUser } from "@/lib/auth";
import { GITHUB_SCOPES, GITHUB_STATE_COOKIE, githubConfig } from "@/lib/github";
import { randomToken } from "@/lib/security/crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const safeNext = (n: string | null) => (n && n.startsWith("/") && !n.startsWith("//") ? n.slice(0, 300) : null);

/** Starts the GitHub OAuth flow. ?mode=login (sign in / sign up) or ?mode=connect (link to the logged-in account). */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const mode = url.searchParams.get("mode") === "connect" ? "connect" : "login";
  const next = safeNext(url.searchParams.get("next"));
  const back = (path: string, error: string) => NextResponse.redirect(new URL(`${path}?error=${encodeURIComponent(error)}`, url));
  const cfg = githubConfig();
  if (!cfg.configured) return back(mode === "connect" ? "/github" : "/login", "Login GitHub belum dikonfigurasi admin (GITHUB_CLIENT_ID & GITHUB_CLIENT_SECRET).");
  if (mode === "connect" && !(await getCurrentUser().catch(() => null))) return NextResponse.redirect(new URL("/login?next=/github", url));

  const state = randomToken(24);
  const jar = await cookies();
  jar.set(GITHUB_STATE_COOKIE, Buffer.from(JSON.stringify({ state, mode, next })).toString("base64url"), {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/api/auth/github", maxAge: 600,
  });
  const auth = new URL("https://github.com/login/oauth/authorize");
  auth.searchParams.set("client_id", cfg.clientId);
  auth.searchParams.set("redirect_uri", cfg.callbackUrl);
  auth.searchParams.set("scope", GITHUB_SCOPES);
  auth.searchParams.set("state", state);
  auth.searchParams.set("allow_signup", "true");
  return NextResponse.redirect(auth);
}
