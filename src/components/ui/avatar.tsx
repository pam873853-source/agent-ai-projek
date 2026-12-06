"use client";
import { useEffect, useState } from "react";
import { UserRound } from "lucide-react";
import clsx from "clsx";

export function initialsOf(name: string, username?: string) {
  return (name || username || "").trim().split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
}

/** Foto profil pengguna; jatuh ke inisial nama bila belum ada foto atau gambar gagal dimuat. */
export function UserAvatar({ src, name, username, className }: { src?: string | null; name: string; username?: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  const initials = initialsOf(name, username);
  return (
    <span className={clsx("relative grid shrink-0 place-items-center overflow-hidden border border-line bg-bg font-mono text-xs font-semibold", className)}>
      {src && !failed
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={src} alt={`Foto profil ${name || username || ""}`} className="size-full object-cover" onError={() => setFailed(true)} draggable={false} />
        : initials || <UserRound className="size-4" />}
    </span>
  );
}
