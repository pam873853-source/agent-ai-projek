"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { AuthShell } from "@/components/auth/AuthShell";
import { Button, Input } from "@/components/ui/primitives";
import { api } from "@/lib/client";
import { Turnstile, type TurnstileHandle } from "@/components/auth/Turnstile";

export default function ForgotPage() {
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [captchaOn, setCaptchaOn] = useState(false);
  const ts = useRef<TurnstileHandle>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError("");
    if (captchaOn && !captcha) { setError("Selesaikan verifikasi anti-bot Cloudflare terlebih dahulu."); return; }
    setLoading(true);
    try { const r = await api<{ message: string }>("/api/auth/forgot-password", { method: "POST", json: { email, turnstileToken: captcha } }); setMsg(r.message); }
    catch (err: any) { setError(err.message); ts.current?.reset(); } finally { setLoading(false); }
  };
  return (
    <AuthShell title="Lupa password" subtitle="Kami akan mengirim tautan reset ke email Anda." footer={<Link href="/login" className="hover:text-fg">Kembali ke login</Link>}>
      {msg ? <p className="rounded-lg border border-line bg-input p-3 text-sm">{msg}</p> : (
        <form onSubmit={submit} className="space-y-4">
          <Input label="Email" type="email" name="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <Turnstile ref={ts} action="forgot" onToken={setCaptcha} onReady={setCaptchaOn} />
          {error && <p role="alert" className="text-xs text-danger">{error}</p>}
          <Button type="submit" className="w-full" loading={loading}>Kirim tautan reset</Button>
        </form>
      )}
    </AuthShell>
  );
}
