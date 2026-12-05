import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { LoginForm } from "@/components/auth/LoginForm";
import { getCurrentUser } from "@/lib/auth";

export const metadata = { title: "Login" };
export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const user = await getCurrentUser().catch(() => null);
  if (user) redirect(user.mustChangePassword ? "/change-password" : "/dashboard");
  return (
    <AuthShell title="Masuk ke AGENT AI" subtitle="Tim AI Anda sudah menunggu." footer={<>Belum punya akun? <Link href="/register" className="text-fg underline-offset-4 hover:underline">Daftar</Link></>}>
      <Suspense><LoginForm /></Suspense>
      <Link href="/forgot-password" className="mt-4 block text-center text-xs text-muted hover:text-fg">Lupa password?</Link>
    </AuthShell>
  );
}
