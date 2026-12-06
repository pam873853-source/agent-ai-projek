import { publicRoute, json, readJson } from "@/lib/api";
import { clientInfo } from "@/lib/auth";
import { turnstileSiteKey, verifyTurnstile } from "@/lib/security/turnstile";
import { HUMAN_COOKIE, HUMAN_PASS_HOURS, createHumanPass, humanGateEnabled, safeNext } from "@/lib/security/human-pass";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Site key publik untuk widget Cloudflare Turnstile (null = nonaktif). */
export const GET = publicRoute(async () => json({ siteKey: turnstileSiteKey(), gate: humanGateEnabled() }));

/** Gerbang pengunjung: verifikasi token Turnstile lalu beri cookie "human pass". */
export const POST = publicRoute(async (req) => {
  const body = await readJson(req);
  const next = safeNext(body?.next);
  const { ip, userAgent } = await clientInfo();
  await verifyTurnstile(body?.turnstileToken, ip, "gate");
  const res = NextResponse.json({ ok: true, next });
  if (turnstileSiteKey()) {
    res.cookies.set(HUMAN_COOKIE, await createHumanPass(userAgent), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: HUMAN_PASS_HOURS * 3600,
    });
  }
  return res;
});
