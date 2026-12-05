import Link from "next/link";
import { Logo } from "@/components/ui/logo";
import { GithubIcon, WhatsappIcon } from "@/components/ui/SocialIcons";
import { SITE } from "@/config/site";

export function Footer() {
  return (
    <footer className="border-t border-line px-5 py-10">
      <div className="mx-auto flex max-w-7xl flex-col gap-8">
        <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
          <Logo />
          <nav className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted">
            <Link href="/about" className="hover:text-fg">About</Link>
            <Link href="/docs" className="hover:text-fg">Documentation</Link>
            <Link href="/privacy" className="hover:text-fg">Privacy Policy</Link>
            <Link href="/terms" className="hover:text-fg">Terms</Link>
          </nav>
          <div className="flex items-center gap-2">
            <a href={SITE.github} target="_blank" rel="noopener noreferrer" aria-label="GitHub" className="focus-ring grid size-10 place-items-center rounded-lg border border-line text-muted transition hover:border-line-3 hover:text-fg">
              <GithubIcon className="size-[18px]" />
            </a>
            <a href={SITE.whatsappChannel} target="_blank" rel="noopener noreferrer" aria-label="Saluran WhatsApp" className="focus-ring grid size-10 place-items-center rounded-lg border border-line text-muted transition hover:border-line-3 hover:text-fg">
              <WhatsappIcon className="size-[18px]" />
            </a>
          </div>
        </div>
        <div className="flex flex-col justify-between gap-2 border-t border-line pt-6 text-xs text-dim sm:flex-row">
          <p>© {new Date().getFullYear()} AGENT AI. All rights reserved.</p>
          <div className="flex flex-wrap gap-x-5 gap-y-1">
            <a href={SITE.github} target="_blank" rel="noopener noreferrer" className="hover:text-fg">github.com/pam873853-source</a>
            <a href={SITE.whatsappChannel} target="_blank" rel="noopener noreferrer" className="hover:text-fg">Saluran WhatsApp</a>
            <a href={SITE.url} className="hover:text-fg">agent-ai-projek.vercel.app</a>
          </div>
        </div>
      </div>
    </footer>
  );
}
