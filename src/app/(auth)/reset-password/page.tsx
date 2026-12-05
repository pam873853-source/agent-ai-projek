"use client";
import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { Button, Input } from "@/components/ui/primitives";
import { api } from "@/lib/client";

function Form() {
  const token = useSearchParams().get("token") ?? "";
  const [p, setP] = useState({ a: "", b: "" });
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError("");
    if (p.a.length < 8) return setError("Password minimal 8 karakter");
    if (p.a !== p.b) return setError("Konfirmasi password tidak sama");
    setLoading(true);
    try { await api("/api/auth/reset-password", { method: "POST", json: { token, password: p.a } }); setDone(true); }
    catch (err: any) { setError(err.message); } finally { setLoading(false); }
  };
  if (!token) return <p className="text-sm text-danger">Token reset tidak ditemukan. Minta tautan baru.</p>;
  if (done) return <div className="space-y-4 text-sm"><p>Password berhasil diubah. Semua session lama telah dicabut.</p><Link href="/login" className="block rounded-lg bg-fg py-2.5 text-center font-medium text-bg">Masuk</Link></div>;
  return (
    <form onSubmit={submit} className="space-y-4">
      <Input label="Password baru" type="password" autoComplete="new-password" value={p.a} onChange={(e) => setP({ ...p, a: e.target.value })} />
      <Input label="Konfirmasi password" type="password" autoComplete="new-password" value={p.b} onChange={(e) => setP({ ...p, b: e.target.value })} />
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
      <Button type="submit" className="w-full" loading={loading}>Simpan password</Button>
    </form>
  );
}

export default function ResetPage() {
  return <AuthShell title="Reset password" footer={<Link href="/login" className="hover:text-fg">Kembali ke login</Link>}><Suspense><Form /></Suspense></AuthShell>;
}
