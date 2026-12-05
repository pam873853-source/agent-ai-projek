import Link from "next/link";
import { Logo } from "@/components/ui/logo";

export function Footer() {
  return (
    <footer className="border-t border-line px-5 py-10">
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
        <Logo />
        <nav className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted">
          <Link href="/about" className="hover:text-fg">About</Link>
          <Link href="/docs" className="hover:text-fg">Documentation</Link>
          <Link href="/privacy" className="hover:text-fg">Privacy Policy</Link>
          <Link href="/terms" className="hover:text-fg">Terms</Link>
        </nav>
        <p className="text-xs text-dim">© {new Date().getFullYear()} AGENT AI. All rights reserved.</p>
      </div>
    </footer>
  );
}
