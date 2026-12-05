"use client";
import Link from "next/link";
import { useState } from "react";
import { AuthShell } from "@/components/auth/AuthShell";
import { Button, Input } from "@/components/ui/primitives";
import { api } from "@/lib/client";

export default function ForgotPage() {
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError(""); setLoading(true);
    try { const r = await api<{ message: string }>("/api/auth/forgot-password", { method: "POST", json: { email } }); setMsg(r.message); }
    catch (err: any) { setError(err.message); } finally { setLoading(false); }
  };
  return (
    <AuthShell title="Lupa password" subtitle="Kami akan mengirim tautan reset ke email Anda." footer={<Link href="/login" className="hover:text-fg">Kembali ke login</Link>}>
      {msg ? <p className="rounded-lg border border-line bg-[#0d0d0d] p-3 text-sm">{msg}</p> : (
        <form onSubmit={submit} className="space-y-4">
          <Input label="Email" type="email" name="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          {error && <p role="alert" className="text-xs text-danger">{error}</p>}
          <Button type="submit" className="w-full" loading={loading}>Kirim tautan reset</Button>
        </form>
      )}
    </AuthShell>
  );
}
