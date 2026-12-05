"use client";

export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string) { super(message); }
}

/** fetch wrapper for same-origin JSON APIs. Redirects on auth/maintenance codes. */
export async function api<T = any>(url: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const { json, ...rest } = init;
  const res = await fetch(url, {
    ...rest,
    headers: { ...(json !== undefined ? { "content-type": "application/json" } : {}), ...(rest.headers ?? {}) },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
    credentials: "same-origin",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (typeof window !== "undefined") {
      if (data.code === "MAINTENANCE" || data.code === "OFFLINE") window.location.href = "/maintenance";
      else if (data.code === "PASSWORD_CHANGE_REQUIRED") window.location.href = "/change-password";
      else if (res.status === 401 && !url.startsWith("/api/auth/")) window.location.href = `/login?next=${encodeURIComponent(location.pathname + location.search)}`;
    }
    throw new ApiError(res.status, data.error ?? `HTTP ${res.status}`, data.code);
  }
  return data as T;
}

export function timeAgo(d: string | Date) {
  const s = Math.max(1, Math.round((Date.now() - new Date(d).getTime()) / 1000));
  if (s < 60) return `${s} dtk lalu`;
  if (s < 3600) return `${Math.round(s / 60)} mnt lalu`;
  if (s < 86400) return `${Math.round(s / 3600)} jam lalu`;
  return new Date(d).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}

export function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
