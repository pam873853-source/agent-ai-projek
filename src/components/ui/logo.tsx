import Link from "next/link";

export function Logo({ href = "/", compact }: { href?: string; compact?: boolean }) {
  return (
    <Link href={href} className="focus-ring flex items-center gap-2.5 rounded-md" aria-label="AGENT AI">
      <span className="grid size-7 grid-cols-2 gap-[3px] rounded-md bg-fg p-[5px]">
        <span className="rounded-[2px] bg-bg" /><span className="rounded-[2px] bg-bg/50" /><span className="rounded-[2px] bg-bg/50" /><span className="rounded-[2px] bg-bg" />
      </span>
      {!compact && (
        <span className="text-sm font-semibold tracking-tight">AGENT AI <span className="text-muted">— 6 PEKERJA</span></span>
      )}
    </Link>
  );
}
