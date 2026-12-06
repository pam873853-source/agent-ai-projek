import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { getCurrentUser } from "@/lib/auth";
import { avatarUrl, getAvatarVersion } from "@/lib/avatar";
import { getSystemStatus } from "@/lib/system";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword) redirect("/change-password");
  if (user.role !== "ADMIN") {
    const status = await getSystemStatus();
    if (status !== "ONLINE") redirect("/maintenance");
  }
  return <AppShell user={{ name: user.name ?? user.username, username: user.username, role: user.role, avatarUrl: avatarUrl(user.id, await getAvatarVersion(user.id)) }}>{children}</AppShell>;
}
