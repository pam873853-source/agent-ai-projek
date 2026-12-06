import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  serverExternalPackages: ["@node-rs/argon2", "pg", "typescript"],
  async headers() {
    const noStore = [{ key: "Cache-Control", value: "private, no-cache, no-store, max-age=0, must-revalidate" }];
    const privatePages = ["/admin", "/admin/:path*", "/dashboard", "/workers", "/workspace", "/projects", "/files", "/history", "/usage", "/settings", "/docs-app", "/change-password", "/login", "/register", "/verify"];
    return [{ source: "/(.*)", headers: securityHeaders }, ...privatePages.map((source) => ({ source, headers: noStore }))];
  },
};

export default nextConfig;
