import { publicRoute, json } from "@/lib/api";
import { getCurrentUser } from "@/lib/auth";
import { avatarUrl, getAvatarVersion } from "@/lib/avatar";

export const GET = publicRoute(async () => {
  const user = await getCurrentUser();
  return json({ user: user ? { ...user, sessionId: undefined, avatarUrl: avatarUrl(user.id, await getAvatarVersion(user.id)) } : null });
});
