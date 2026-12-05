import type { MetadataRoute } from "next";
import { baseUrl } from "@/config/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = baseUrl();
  return ["", "/about", "/docs", "/privacy", "/terms", "/login", "/register"].map((p) => ({ url: `${base}${p}`, changeFrequency: "weekly", priority: p === "" ? 1 : 0.5 }));
}
