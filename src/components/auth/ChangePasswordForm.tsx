"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Input } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/client";

export function ChangePasswordForm({ redirectTo }: { redirectTo?: string }) {
  const router = useRouter();
  const toast = useToast();
  const [f, setF] = useState({ currentPassword: "", newPassword: "", confirm: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError("");
    if (f.newPassword.length < 8) return setError("Password baru minimal 8 karakter");
    if (f.newPassword !== f.confirm) return setError("Konfirmasi password tidak sama");
    if (f.newPassword === f.currentPassword) return setError("Password baru harus berbeda");
    setLoading(true);
    try {
      await api("/api/auth/change-password", { method: "POST", json: { currentPassword: f.currentPassword, newPassword: f.newPassword } });
      toast("success", "Password berhasil diubah");
      setF({ currentPassword: "", newPassword: "", confirm: "" });
      if (redirectTo) { router.replace(redirectTo); router.refresh(); }
    } catch (err: any) { setError(err.message); } finally { setLoading(false); }
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Input label="Password saat ini" type="password" autoComplete="current-password" value={f.currentPassword} onChange={(e) => setF({ ...f, currentPassword: e.target.value })} />
      <Input label="Password baru" type="password" autoComplete="new-password" value={f.newPassword} onChange={(e) => setF({ ...f, newPassword: e.target.value })} />
      <Input label="Konfirmasi password baru" type="password" autoComplete="new-password" value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} />
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
      <Button type="submit" className="w-full" loading={loading}>Simpan password</Button>
    </form>
  );
}
