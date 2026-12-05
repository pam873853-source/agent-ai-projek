import { publicRoute, json } from "@/lib/api";
import { getCurrentUser } from "@/lib/auth";

export const GET = publicRoute(async () => {
  const user = await getCurrentUser();
  return json({ user: user ? { ...user, sessionId: undefined } : null });
});
