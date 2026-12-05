import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { ChangePasswordForm } from "@/components/auth/ChangePasswordForm";
import { getCurrentUser } from "@/lib/auth";

export const metadata = { title: "Ganti Password" };
export const dynamic = "force-dynamic";

export default async function ChangePasswordPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return (
    <AuthShell title={user.mustChangePassword ? "Wajib ganti password" : "Ganti password"}
      subtitle={user.mustChangePassword ? "Ini login pertama Anda. Demi keamanan, ganti password awal sebelum melanjutkan." : undefined}>
      <ChangePasswordForm redirectTo={user.role === "ADMIN" ? "/admin" : "/dashboard"} />
    </AuthShell>
  );
}
