// Public, client-safe site information (no secrets).
export const SITE = {
  name: "AGENT AI — 6 PEKERJA",
  /** Production base URL. Override with APP_URL (server) when deploying to another domain. */
  url: "https://agent-ai-projek.vercel.app",
  github: "https://github.com/pam873853-source",
  whatsappChannel: "https://whatsapp.com/channel/0029VbEbK4dHgZWWJmXFP52o",
} as const;

export function baseUrl() {
  const env = process.env.APP_URL?.trim().replace(/\/$/, "");
  return env || SITE.url;
}
