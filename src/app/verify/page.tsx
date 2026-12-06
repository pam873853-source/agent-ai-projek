import { Suspense } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { HUMAN_COOKIE, humanGateEnabled, safeNext, verifyHumanPass } from "@/lib/security/human-pass";
import { VerifyGate } from "./VerifyGate";

export const metadata = { title: "Verifikasi keamanan", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  if (!humanGateEnabled()) redirect(next);
  const ua = ((await headers()).get("user-agent") ?? "").slice(0, 300);
  if (await verifyHumanPass((await cookies()).get(HUMAN_COOKIE)?.value, ua)) redirect(next);
  return <Suspense><VerifyGate next={next} /></Suspense>;
}
