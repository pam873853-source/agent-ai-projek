import type { MetadataRoute } from "next";
import { baseUrl } from "@/config/site";

export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", "/admin", "/dashboard", "/workspace", "/settings"] }], sitemap: `${baseUrl()}/sitemap.xml` };
}
