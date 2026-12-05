"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRef } from "react";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { ArrowRight } from "lucide-react";

const HeroLineup = dynamic(() => import("@/components/office3d/HeroLineup"), { ssr: false, loading: () => <div className="skeleton h-full w-full" /> });

export function Hero({ title, description, status }: { title: string; description: string; status: string }) {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const yText = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : -80]);
  const yVisual = useTransform(scrollYProgress, [0, 1], [0, reduce ? 0 : 120]);
  const opacity = useTransform(scrollYProgress, [0, 0.8], [1, reduce ? 1 : 0.2]);
  const words = title.split(" ");
  return (
    <section id="home" ref={ref} className="grid-bg relative overflow-hidden pt-28 sm:pt-32">
      <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 pb-16 lg:grid-cols-[1.05fr_1fr]">
        <motion.div style={{ y: yText, opacity }}>
          <motion.span initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="inline-flex items-center gap-2 rounded-full border border-line bg-card px-3 py-1 font-mono text-[11px] tracking-widest text-muted">
            <span className={`size-1.5 rounded-full ${status === "ONLINE" ? "bg-fg animate-pulse" : "bg-warn"}`} /> SYSTEM {status} · MULTI-AGENT AI WORKSPACE
          </motion.span>
          <h1 className="mt-6 text-5xl font-semibold leading-[1.02] tracking-tight sm:text-6xl lg:text-7xl">
            {words.map((w, i) => (
              <motion.span key={i} className="mr-[0.25em] inline-block" initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + i * 0.07, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}>{w}</motion.span>
            ))}
          </h1>
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }} className="mt-6 max-w-xl text-base leading-relaxed text-muted sm:text-lg">{description}</motion.p>
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.65 }} className="mt-8 flex flex-wrap gap-3">
            <Link href="/register" className="focus-ring group inline-flex h-12 items-center gap-2 rounded-lg bg-fg px-6 text-sm font-medium text-bg transition hover:bg-[#e6e6e6]">
              Mulai Sekarang <ArrowRight className="size-4 transition group-hover:translate-x-0.5" />
            </Link>
            <a href="#agents" className="focus-ring inline-flex h-12 items-center rounded-lg border border-line bg-card px-6 text-sm font-medium transition hover:border-line-2">Kenali Para Agent</a>
          </motion.div>
          <div className="mt-10 grid max-w-md grid-cols-3 gap-4 border-t border-line pt-6 font-mono text-xs text-muted">
            <div><p className="text-2xl font-semibold text-fg">6</p>AI WORKERS</div>
            <div><p className="text-2xl font-semibold text-fg">5</p>AI PROVIDERS</div>
            <div><p className="text-2xl font-semibold text-fg">1</p>TEAM</div>
          </div>
        </motion.div>
        <motion.div style={{ y: yVisual }} className="relative h-[380px] sm:h-[480px]">
          <div className="absolute inset-0 rounded-3xl border border-line bg-[#0c0c0c]" />
          <div className="absolute inset-0"><HeroLineup /></div>
          <div className="pointer-events-none absolute bottom-4 left-4 right-4 flex justify-between font-mono text-[10px] tracking-widest text-dim">
            <span>RAKA · LIANA · MISEL</span><span>BIMA · KELLY · DIMAS</span>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
