"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Menu, X } from "lucide-react";
import { Logo } from "@/components/ui/logo";
import { GithubIcon, WhatsappIcon } from "@/components/ui/SocialIcons";
import { SITE } from "@/config/site";
import { ThemeToggle } from "@/components/theme/ThemeToggle";

const LINKS = [
  { href: "/#home", label: "Home" },
  { href: "/#agents", label: "Our Agents" },
  { href: "/#features", label: "Features" },
  { href: "/#how", label: "How It Works" },
];

export function Navbar({ loggedIn }: { loggedIn?: boolean }) {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 12);
    on(); window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <header className={`fixed inset-x-0 top-0 z-50 transition-all duration-300 ${open ? "bg-bg border-b border-line" : scrolled ? "glass border-b border-line" : "border-b border-transparent"}`}>
      <nav className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5">
        <Logo />
        <ul className="hidden items-center gap-1 md:flex">
          {LINKS.map((l) => (
            <li key={l.href}><a href={l.href} className="focus-ring rounded-md px-3 py-2 text-sm text-muted transition hover:text-fg">{l.label}</a></li>
          ))}
        </ul>
        <div className="hidden items-center gap-2 md:flex">
          <ThemeToggle />
          <a href={SITE.github} target="_blank" rel="noopener noreferrer" aria-label="GitHub" className="focus-ring grid size-9 place-items-center rounded-lg text-muted transition hover:text-fg"><GithubIcon /></a>
          <a href={SITE.whatsappChannel} target="_blank" rel="noopener noreferrer" aria-label="Saluran WhatsApp" className="focus-ring grid size-9 place-items-center rounded-lg text-muted transition hover:text-fg"><WhatsappIcon /></a>
          {loggedIn ? (
            <Link href="/dashboard" className="focus-ring rounded-lg bg-fg px-4 py-2 text-sm font-medium text-bg transition hover:bg-fg-hover">Dashboard</Link>
          ) : (<>
            <Link href="/login" className="focus-ring rounded-lg px-4 py-2 text-sm text-muted transition hover:text-fg">Login</Link>
            <Link href="/register" className="focus-ring rounded-lg bg-fg px-4 py-2 text-sm font-medium text-bg transition hover:bg-fg-hover">Get Started</Link>
          </>)}
        </div>
        <button className="focus-ring grid size-10 place-items-center rounded-lg border border-line md:hidden" onClick={() => setOpen(!open)} aria-label="Menu" aria-expanded={open}>
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </nav>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden bg-bg border-b border-line md:hidden">
            <div className="flex flex-col gap-1 px-5 py-4">
              {LINKS.map((l) => <a key={l.href} href={l.href} onClick={() => setOpen(false)} className="rounded-lg px-3 py-3 text-sm text-muted hover:bg-card hover:text-fg">{l.label}</a>)}
              <div className="mt-2"><p className="mb-1.5 px-1 text-xs text-dim">Tampilan</p><ThemeToggle withLabels className="w-full" /></div>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <a href={SITE.github} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-2 rounded-lg border border-line py-3 text-sm text-muted"><GithubIcon /> GitHub</a>
                <a href={SITE.whatsappChannel} target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-2 rounded-lg border border-line py-3 text-sm text-muted"><WhatsappIcon /> WhatsApp</a>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {loggedIn ? <Link href="/dashboard" className="col-span-2 rounded-lg bg-fg py-3 text-center text-sm font-medium text-bg">Dashboard</Link> : (<>
                  <Link href="/login" className="rounded-lg border border-line py-3 text-center text-sm">Login</Link>
                  <Link href="/register" className="rounded-lg bg-fg py-3 text-center text-sm font-medium text-bg">Get Started</Link>
                </>)}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
