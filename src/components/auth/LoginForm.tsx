"use client";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button, Input } from "@/components/ui/primitives";
import { api } from "@/lib/client";
import { GithubLoginButton, OAuthError } from "./GithubLoginButton";

export function LoginForm({ adminOnly }: { adminOnly?: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const [form, setForm] = useState({ identifier: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(""); setLoading(true);
    try {
      const r = await api<{ role: string; mustChangePassword: boolean }>("/api/auth/login", { method: "POST", json: { ...form, adminOnly } });
      const next = params.get("next");
      if (r.mustChangePassword) router.replace("/change-password");
      else if (adminOnly) router.replace("/admin");
      else router.replace(next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard");
      router.refresh();
    } catch (err: any) { setError(err.message); setLoading(false); }
  };
  return (
    <>
    {!adminOnly && <OAuthError />}
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Input label={adminOnly ? "Username admin" : "Email atau username"} name="identifier" autoComplete="username" required value={form.identifier} onChange={(e) => setForm({ ...form, identifier: e.target.value })} />
      <Input label="Password" name="password" type="password" autoComplete="current-password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
      {error && <p role="alert" className="rounded-lg border border-danger-line bg-danger-bg px-3 py-2 text-xs text-danger">{error}</p>}
      <Button type="submit" className="w-full" loading={loading}>{adminOnly ? "Masuk sebagai Admin" : "Masuk"}</Button>
    </form>
    {!adminOnly && <GithubLoginButton />}
    </>
  );
}
