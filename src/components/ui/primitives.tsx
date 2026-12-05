"use client";
import { forwardRef, useState } from "react";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import clsx from "clsx";

type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "danger"; size?: "sm" | "md" | "lg"; loading?: boolean };

export const Button = forwardRef<HTMLButtonElement, BtnProps>(function Button({ variant = "primary", size = "md", loading, className, children, disabled, ...rest }, ref) {
  return (
    <button ref={ref} disabled={disabled || loading}
      className={clsx(
        "focus-ring inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-all duration-200 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50",
        size === "sm" && "h-8 px-3 text-xs", size === "md" && "h-10 px-4 text-sm", size === "lg" && "h-12 px-6 text-sm",
        variant === "primary" && "bg-fg text-bg hover:bg-fg-hover",
        variant === "secondary" && "border border-line bg-card text-fg hover:border-line-2 hover:bg-card-2",
        variant === "ghost" && "text-muted hover:bg-card hover:text-fg",
        variant === "danger" && "border border-danger-line bg-danger-bg text-danger hover:bg-danger-bg-2",
        className,
      )} {...rest}>
      {loading && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  );
});

export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement> & { label?: string; error?: string }>(function Input({ label, error, className, id, type, ...rest }, ref) {
  const inputId = id ?? rest.name;
  const isPassword = type === "password";
  const [show, setShow] = useState(false);
  return (
    <label className="block" htmlFor={inputId}>
      {label && <span className="mb-1.5 block text-xs font-medium text-muted">{label}</span>}
      <span className="relative block">
        <input ref={ref} id={inputId} type={isPassword && show ? "text" : type}
          className={clsx("focus-ring h-10 w-full rounded-lg border bg-input px-3 text-sm text-fg placeholder:text-dim transition-colors focus:border-line-2", isPassword && "pr-10", error ? "border-danger-line" : "border-line", className)}
          {...rest} />
        {isPassword && (
          <button type="button" onClick={(e) => { e.preventDefault(); setShow((v) => !v); }}
            className="focus-ring absolute inset-y-0 right-0 grid w-10 place-items-center rounded-r-lg text-muted hover:text-fg"
            aria-label={show ? "Sembunyikan password" : "Tampilkan password"} aria-pressed={show} title={show ? "Sembunyikan password" : "Tampilkan password"}>
            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        )}
      </span>
      {error && <span className="mt-1 block text-xs text-danger">{error}</span>}
    </label>
  );
});

export function Textarea({ label, className, ...rest }: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string }) {
  return (
    <label className="block">
      {label && <span className="mb-1.5 block text-xs font-medium text-muted">{label}</span>}
      <textarea className={clsx("focus-ring w-full rounded-lg border border-line bg-input p-3 text-sm text-fg placeholder:text-dim focus:border-line-2", className)} {...rest} />
    </label>
  );
}

export function Select({ label, className, children, ...rest }: React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string }) {
  return (
    <label className="block">
      {label && <span className="mb-1.5 block text-xs font-medium text-muted">{label}</span>}
      <select className={clsx("focus-ring h-10 w-full rounded-lg border border-line bg-input px-3 text-sm text-fg", className)} {...rest}>{children}</select>
    </label>
  );
}

export function Card({ className, children, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  // a custom padding (e.g. "p-0") passed via className replaces the default p-5
  const customPad = /(^|\s)p-\d/.test(className ?? "");
  return <div className={clsx("card", !customPad && "p-5", className)} {...rest}>{children}</div>;
}

export function Badge({ children, tone = "default", className }: { children: React.ReactNode; tone?: "default" | "ok" | "warn" | "danger" | "solid"; className?: string }) {
  return (
    <span className={clsx("inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider",
      tone === "default" && "border-line text-muted", tone === "ok" && "border-line-2 bg-card-2 text-fg",
      tone === "warn" && "border-warn-line text-warn", tone === "danger" && "border-danger-line text-danger", tone === "solid" && "border-fg bg-fg text-bg", className)}>
      {children}
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx("skeleton", className)} />;
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label?: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}
      className={clsx("focus-ring relative h-6 w-11 shrink-0 rounded-full border transition-colors disabled:opacity-50", checked ? "border-fg bg-fg" : "border-line bg-input")}>
      <span className={clsx("absolute top-0.5 size-4.5 rounded-full transition-all", checked ? "left-[22px] bg-bg" : "left-0.5 bg-muted")} style={{ width: 18, height: 18 }} />
    </button>
  );
}

export function EmptyState({ icon, title, body, action }: { icon?: React.ReactNode; title: string; body?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line px-6 py-12 text-center">
      {icon && <div className="mb-3 text-muted">{icon}</div>}
      <p className="text-sm font-medium">{title}</p>
      {body && <p className="mt-1 max-w-sm text-xs text-muted">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; wide?: boolean }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4" onClick={onClose} role="dialog" aria-modal="true" aria-label={title}>
      <div className={clsx("card max-h-[90dvh] w-full overflow-y-auto rounded-b-none p-5 sm:rounded-2xl", wide ? "sm:max-w-3xl" : "sm:max-w-lg")} onClick={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold">{title}</h2>
          <button onClick={onClose} className="text-muted hover:text-fg" aria-label="Tutup">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}
