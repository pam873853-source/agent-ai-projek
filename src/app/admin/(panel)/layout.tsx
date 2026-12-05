import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { AdminTabs } from "@/components/admin/AdminTabs";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin Panel" };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/admin/login");
  if (user.mustChangePassword) redirect("/change-password");
  if (user.role !== "ADMIN") redirect("/dashboard");
  return (
    <AppShell user={{ name: user.name ?? user.username, username: user.username, role: user.role }}>
      <AdminTabs />
      <div className="p-4 sm:p-6 lg:p-8">{children}</div>
    </AppShell>
  );
}
