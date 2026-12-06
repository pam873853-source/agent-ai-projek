"use client";
import { useSearchParams } from "next/navigation";
import { GithubIcon } from "@/components/ui/SocialIcons";

/** Full-page navigation to the GitHub OAuth flow (not fetch — GitHub needs a top-level redirect). */
export function GithubLoginButton({ label = "Masuk dengan GitHub" }: { label?: string }) {
  const params = useSearchParams();
  const next = params.get("next");
  const href = `/api/auth/github?mode=login${next && next.startsWith("/") && !next.startsWith("//") ? `&next=${encodeURIComponent(next)}` : ""}`;
  return (
    <>
      <div className="my-5 flex items-center gap-3 text-[11px] uppercase tracking-widest text-dim"><span className="h-px flex-1 bg-line" />atau<span className="h-px flex-1 bg-line" /></div>
      <a href={href} className="focus-ring flex h-11 w-full items-center justify-center gap-2.5 rounded-lg border border-line bg-card text-sm font-medium transition-colors hover:border-line-2 hover:bg-card-2">
        <GithubIcon className="size-[18px]" />{label}
      </a>
    </>
  );
}

/** Shows ?error=... set by the OAuth callback. */
export function OAuthError() {
  const error = useSearchParams().get("error");
  if (!error) return null;
  return <p role="alert" className="mb-4 rounded-lg border border-danger-line bg-danger-bg px-3 py-2 text-xs text-danger">{error}</p>;
}
