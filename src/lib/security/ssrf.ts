import { lookup } from "node:dns/promises";
import net from "node:net";
import { HttpError } from "@/lib/errors";

function isPrivateIp(ip: string) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224
    );
  }
  const v = ip.toLowerCase();
  if (v.startsWith("::ffff:")) return isPrivateIp(v.slice(7));
  return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80");
}

/** Validates that a user-supplied URL is public http(s) and does not resolve to internal addresses. */
export async function assertPublicUrl(raw: string) {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new HttpError(400, "URL tidak valid");
  }
  if (!["http:", "https:"].includes(url.protocol)) throw new HttpError(400, "Hanya URL http/https yang diizinkan");
  if (url.username || url.password) throw new HttpError(400, "URL dengan kredensial tidak diizinkan");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (/^(localhost|.*\.local|.*\.internal)$/i.test(host)) throw new HttpError(400, "Host internal tidak diizinkan");
  const addrs = net.isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
  if (!addrs.length) throw new HttpError(400, "Host tidak dapat di-resolve");
  if (addrs.some((a) => isPrivateIp(a.address))) throw new HttpError(400, "Alamat jaringan privat tidak diizinkan");
  return url;
}

/** fetch() that re-validates every redirect hop against SSRF rules. */
export async function safeFetch(raw: string, init: RequestInit = {}, maxRedirects = 4): Promise<{ res: Response; url: string }> {
  let current = raw;
  for (let i = 0; i <= maxRedirects; i++) {
    await assertPublicUrl(current);
    const res = await fetch(current, { ...init, redirect: "manual" });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      current = new URL(res.headers.get("location")!, current).toString();
      continue;
    }
    return { res, url: current };
  }
  throw new HttpError(400, "Terlalu banyak redirect");
}

export { isPrivateIp };
