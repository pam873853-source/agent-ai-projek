"use client";
import Link from "next/link";
import { Suspense, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { Button, Input } from "@/components/ui/primitives";
import { api } from "@/lib/client";
import { Turnstile, type TurnstileHandle } from "@/components/auth/Turnstile";
import { GithubLoginButton } from "@/components/auth/GithubLoginButton";

export default function RegisterPage() {
  const router = useRouter();
  const [f, setF] = useState({ name: "", username: "", email: "", password: "", confirm: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [captchaOn, setCaptchaOn] = useState(false);
  const ts = useRef<TurnstileHandle>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (f.name.trim().length < 2) errs.name = "Nama minimal 2 karakter";
    if (!/^[a-zA-Z0-9_.-]{3,32}$/.test(f.username)) errs.username = "3–32 karakter: huruf, angka, _ . -";
    if (!/^\S+@\S+\.\S+$/.test(f.email)) errs.email = "Email tidak valid";
    if (f.password.length < 8) errs.password = "Password minimal 8 karakter";
    if (f.password !== f.confirm) errs.confirm = "Konfirmasi password tidak sama";
    setErrors(errs); setError("");
    if (Object.keys(errs).length) return;
    if (captchaOn && !captcha) { setError("Selesaikan verifikasi anti-bot Cloudflare terlebih dahulu."); return; }
    setLoading(true);
    try {
      await api("/api/auth/register", { method: "POST", json: { name: f.name, username: f.username, email: f.email, password: f.password, turnstileToken: captcha } });
      router.replace("/dashboard"); router.refresh();
    } catch (err: any) { setError(err.message); setLoading(false); ts.current?.reset(); }
  };
  return (
    <AuthShell title="Buat akun" subtitle="Mulai bekerja dengan enam pekerja AI." footer={<>Sudah punya akun? <Link href="/login" className="text-fg underline-offset-4 hover:underline">Masuk</Link></>}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Input label="Nama" name="name" autoComplete="name" value={f.name} onChange={set("name")} error={errors.name} />
        <Input label="Username" name="username" autoComplete="username" value={f.username} onChange={set("username")} error={errors.username} />
        <Input label="Email" name="email" type="email" autoComplete="email" value={f.email} onChange={set("email")} error={errors.email} />
        <Input label="Password" name="password" type="password" autoComplete="new-password" value={f.password} onChange={set("password")} error={errors.password} />
        <Input label="Konfirmasi password" name="confirm" type="password" autoComplete="new-password" value={f.confirm} onChange={set("confirm")} error={errors.confirm} />
        <Turnstile ref={ts} action="register" onToken={setCaptcha} onReady={setCaptchaOn} />
        {error && <p role="alert" className="rounded-lg border border-danger-line bg-danger-bg px-3 py-2 text-xs text-danger">{error}</p>}
        <Button type="submit" className="w-full" loading={loading}>Daftar</Button>
      </form>
      <Suspense><GithubLoginButton label="Daftar dengan GitHub" /></Suspense>
    </AuthShell>
  );
}
