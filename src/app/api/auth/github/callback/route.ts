import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { clientInfo, createSession, getCurrentUser, hashPassword } from "@/lib/auth";
import { one } from "@/lib/db";
import { ensureGithubTables, exchangeCode, fetchGithubProfile, GITHUB_STATE_COOKIE, saveGithubAccount } from "@/lib/github";
import { notify } from "@/lib/notifications";
import { randomToken, safeEqual } from "@/lib/security/crypto";
import { rateLimit } from "@/lib/security/rate-limit";
import { getSetting, getSystemStatus } from "@/lib/system";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function uniqueUsername(login: string) {
  const base = login.replace(/[^a-zA-Z0-9_.-]/g, "").slice(0, 28).padEnd(3, "_");
  const admin = process.env.ADMIN_USERNAME?.trim().toLowerCase();
  for (let i = 0; i < 50; i++) {
    const candidate = i === 0 ? base : `${base.slice(0, 26)}-${i + 1}`;
    if (candidate.toLowerCase() === admin) continue;
    if (!(await one(`SELECT 1 FROM users WHERE lower(username) = lower($1)`, [candidate]))) return candidate;
  }
  return `${base.slice(0, 20)}-${randomToken(4).toLowerCase().replace(/[^a-z0-9]/g, "")}`;
}

/** GitHub redirects here after the user authorizes the OAuth App. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const jar = await cookies();
  const raw = jar.get(GITHUB_STATE_COOKIE)?.value;
  jar.delete({ name: GITHUB_STATE_COOKIE, path: "/api/auth/github" });
  let saved: { state: string; mode: "login" | "connect"; next: string | null } | null = null;
  try { saved = raw ? JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) : null; } catch { saved = null; }
  const mode = saved?.mode ?? "login";
  const fail = (msg: string) => NextResponse.redirect(new URL(`${mode === "connect" ? "/github" : "/login"}?error=${encodeURIComponent(msg)}`, url));

  if (url.searchParams.get("error")) return fail(url.searchParams.get("error") === "access_denied" ? "Otorisasi GitHub dibatalkan." : `GitHub: ${url.searchParams.get("error_description") ?? url.searchParams.get("error")}`);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state || !saved || !safeEqual(state, saved.state)) return fail("Sesi login GitHub tidak valid atau kedaluwarsa. Silakan coba lagi.");

  try {
    const { ip } = await clientInfo();
    await rateLimit(`github-oauth:${ip}`, 30, 900);
    await ensureGithubTables();
    const { token, scope } = await exchangeCode(code);
    const profile = await fetchGithubProfile(token);
    const linked = await one<{ user_id: string }>(`SELECT user_id FROM github_accounts WHERE github_id = $1`, [profile.id]);

    // ---- connect GitHub to the account that is already logged in ----
    if (mode === "connect") {
      const me = await getCurrentUser();
      if (!me) return NextResponse.redirect(new URL("/login?next=/github", url));
      if (linked && linked.user_id !== me.id) return fail(`Akun GitHub @${profile.login} sudah terhubung ke pengguna lain.`);
      await saveGithubAccount(me.id, profile, token, scope);
      await notify(me.id, "GitHub terhubung", `Akun @${profile.login} berhasil dihubungkan.`, "SUCCESS", "/github").catch(() => {});
      return NextResponse.redirect(new URL("/github?connected=1", url));
    }

    // ---- sign in / sign up with GitHub ----
    let userId = linked?.user_id ?? null;
    if (!userId && profile.verifiedEmail) {
      // same verified e-mail as an existing account → link it
      userId = (await one<{ id: string }>(`SELECT id FROM users WHERE lower(email) = lower($1)`, [profile.verifiedEmail]))?.id ?? null;
    }
    let created = false;
    if (!userId) {
      const settings = await getSetting<{ allowRegistration?: boolean }>("agent_settings", {});
      if (settings.allowRegistration === false) return fail("Pendaftaran akun baru sedang ditutup oleh admin.");
      const username = await uniqueUsername(profile.login);
      const emailFree = profile.verifiedEmail && !(await one(`SELECT 1 FROM users WHERE lower(email) = lower($1)`, [profile.verifiedEmail]));
      const u = await one<{ id: string }>(
        `INSERT INTO users (email, username, name, password_hash) VALUES ($1,$2,$3,$4) RETURNING id`,
        [emailFree ? profile.verifiedEmail : null, username, profile.name || profile.login, await hashPassword(randomToken(32))],
      );
      userId = u!.id;
      created = true;
    }
    const user = await one<{ id: string; role: string; status: string; must_change_password: boolean }>(`SELECT id, role, status, must_change_password FROM users WHERE id = $1`, [userId]);
    if (!user) return fail("Akun tidak ditemukan.");
    if (user.status === "BLOCKED") return fail("Akun Anda diblokir oleh admin.");
    const status = await getSystemStatus();
    if (status !== "ONLINE" && user.role !== "ADMIN") return fail(status === "MAINTENANCE" ? "Sistem sedang maintenance." : "Sistem sedang offline.");
    await saveGithubAccount(user.id, profile, token, scope);
    await createSession(user.id);
    if (created) await notify(user.id, "Selamat datang di AGENT AI", `Akun dibuat dengan GitHub @${profile.login}.`, "SUCCESS", "/workspace").catch(() => {});
    const dest = user.must_change_password ? "/change-password" : saved.next ?? "/dashboard";
    return NextResponse.redirect(new URL(dest, url));
  } catch (e) {
    console.error("[github-oauth]", e);
    return fail((e as Error).message || "Login GitHub gagal.");
  }
}
