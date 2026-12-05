import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { AuthShell } from "@/components/auth/AuthShell";
import { LoginForm } from "@/components/auth/LoginForm";
import { getCurrentUser } from "@/lib/auth";

export const metadata = { title: "Admin Login" };
export const dynamic = "force-dynamic";

export default async function AdminLoginPage() {
  const user = await getCurrentUser().catch(() => null);
  if (user?.role === "ADMIN") redirect(user.mustChangePassword ? "/change-password" : "/admin");
  return (
    <AuthShell title="Admin Panel" subtitle="Hanya akun dengan role ADMIN yang dapat masuk."
      footer={<>Bukan admin? <Link href="/login" className="text-fg underline-offset-4 hover:underline">Masuk sebagai pengguna</Link> · <Link href="/" className="text-fg underline-offset-4 hover:underline">Beranda</Link></>}>
      <div className="mb-5 flex items-center gap-2 rounded-lg border border-line bg-input px-3 py-2 text-xs text-muted"><ShieldCheck className="size-4" /> Login dibatasi rate limit & dicatat di admin log.</div>
      <Suspense><LoginForm adminOnly /></Suspense>
    </AuthShell>
  );
}
