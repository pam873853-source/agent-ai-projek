"use client";
import Link from "next/link";
import { useRef } from "react";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { Boxes, Bug, Code2, FolderGit2, History, MessagesSquare, MonitorSmartphone, Users, ArrowRight } from "lucide-react";
import { AGENTS } from "@/config/agents";
import { Office } from "@/components/office3d/Office";
import { Reveal } from "./Reveal";

const PROVIDER_LABEL: Record<string, string> = { raka: "Claude", liana: "OpenAI / Claude", misel: "Gemini", bima: "Claude / OpenAI", kelly: "OpenRouter / OpenAI / Claude", dimas: "Groq / Gemini" };

function SectionHead({ eyebrow, title, desc }: { eyebrow: string; title: string; desc?: string }) {
  return (
    <Reveal className="mx-auto mb-12 max-w-2xl text-center">
      <p className="font-mono text-[11px] tracking-[0.25em] text-muted">{eyebrow}</p>
      <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-5xl">{title}</h2>
      {desc && <p className="mt-4 text-muted">{desc}</p>}
    </Reveal>
  );
}

export function OfficeSection() {
  return (
    <section id="office" className="px-5 py-24">
      <div className="mx-auto max-w-7xl">
        <SectionHead eyebrow="INTERACTIVE 3D OFFICE" title="Kantor virtual tim AI Anda." desc="Status setiap karakter berasal langsung dari tugas yang sedang dijalankan di backend — bukan animasi palsu." />
        <Reveal><Office height="h-[460px] sm:h-[620px]" /></Reveal>
      </div>
    </section>
  );
}

export function AgentsSection() {
  return (
    <section id="agents" className="px-5 py-24">
      <div className="mx-auto max-w-7xl">
        <SectionHead eyebrow="OUR AGENTS" title="Enam spesialis. Satu tim." />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {AGENTS.map((a, i) => (
            <Reveal key={a.id} delay={(i % 3) * 0.08}>
              <motion.article whileHover={{ y: -4 }} className="card group h-full p-6 transition-colors hover:border-line-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs text-dim">{a.code}</span>
                  <span className="rounded-md border border-line px-2 py-0.5 font-mono text-[10px] tracking-wider text-muted">{PROVIDER_LABEL[a.id]}</span>
                </div>
                <div className="mt-6 flex items-center gap-3">
                  <div className="grid size-12 place-items-center rounded-xl border border-line font-mono text-lg font-semibold" style={{ background: a.palette.top }}>{a.name[0]}</div>
                  <div>
                    <h3 className="text-xl font-semibold tracking-tight">{a.name}</h3>
                    <p className="text-sm text-muted">{a.role}</p>
                  </div>
                </div>
                <p className="mt-4 text-sm leading-relaxed text-muted">{a.short}</p>
                <p className="mt-6 font-mono text-[11px] tracking-widest text-dim transition group-hover:text-fg">{a.workingLabel}</p>
              </motion.article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

const FEATURES = [
  { icon: Users, t: "6 Specialized AI Workers", d: "Frontend, bug fixing, UI/UX & 3D, backend, koordinasi, dan QA — masing-masing dengan model & prompt sendiri." },
  { icon: MessagesSquare, t: "Real-Time AI Collaboration", d: "Kelly membagi tugas, agent saling menyerahkan hasil. Setiap event dialirkan langsung lewat SSE." },
  { icon: Code2, t: "AI Coding Assistant", d: "Streaming jawaban, markdown, syntax highlight, salin & unduh kode." },
  { icon: Bug, t: "Automatic Bug Fixing", d: "Upload ZIP, log, atau screenshot. Liana menulis file perbaikan yang dapat diunduh." },
  { icon: Boxes, t: "3D Virtual Office", d: "Kantor voxel interaktif dengan karakter yang bereaksi terhadap status tugas sungguhan." },
  { icon: MonitorSmartphone, t: "Website Testing", d: "Dimas menjalankan analisis statis & uji HTTP nyata lalu membuat laporan QA." },
  { icon: FolderGit2, t: "Project Generation", d: "File hasil agent disimpan ke proyek, bisa diedit di File Manager dan diunduh sebagai ZIP." },
  { icon: History, t: "Chat History", d: "Semua percakapan, tugas, dan log tersimpan di Neon PostgreSQL." },
];

export function FeaturesSection() {
  return (
    <section id="features" className="border-y border-line bg-[#0b0b0b] px-5 py-24">
      <div className="mx-auto max-w-7xl">
        <SectionHead eyebrow="FEATURES" title="Semua yang dibutuhkan tim digital." />
        <div className="grid gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f, i) => (
            <Reveal key={f.t} delay={(i % 4) * 0.06} className="h-full">
              <div className="group h-full bg-[#0b0b0b] p-6 transition-colors hover:bg-card">
                <f.icon className="size-5 text-muted transition group-hover:text-fg" />
                <h3 className="mt-5 font-semibold">{f.t}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{f.d}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

const STEPS = [
  ["Buat akun", "Daftar dan masuk ke dashboard yang aman."],
  ["Kirim perintah", "Tulis kebutuhan Anda atau unggah file/ZIP proyek."],
  ["Kelly menganalisis", "Coordinator memahami tugas dan memilih agent yang tepat."],
  ["Tim bekerja", "Misel mendesain, Raka & Bima membangun, Liana memperbaiki."],
  ["Dimas menguji", "Hasil diuji; bug dikirim kembali ke Liana lalu diuji ulang."],
  ["Unduh hasil", "Review file di File Manager lalu unduh sebagai ZIP."],
];

export function HowSection() {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start 80%", "end 50%"] });
  const scaleY = useTransform(scrollYProgress, [0, 1], [reduce ? 1 : 0, 1]);
  return (
    <section id="how" className="px-5 py-24">
      <div className="mx-auto max-w-3xl">
        <SectionHead eyebrow="HOW IT WORKS" title="Dari perintah ke produk." />
        <div ref={ref} className="relative pl-10">
          <div className="absolute bottom-2 left-[15px] top-2 w-px bg-line" />
          <motion.div style={{ scaleY, transformOrigin: "top" }} className="absolute bottom-2 left-[15px] top-2 w-px bg-fg" />
          {STEPS.map(([t, d], i) => (
            <Reveal key={t} className="relative pb-10 last:pb-0" y={20}>
              <span className="absolute -left-10 top-0 grid size-8 place-items-center rounded-full border border-line bg-bg font-mono text-xs">{i + 1}</span>
              <h3 className="text-lg font-semibold">{t}</h3>
              <p className="mt-1 text-muted">{d}</p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

export function CtaSection() {
  return (
    <section className="px-5 pb-24">
      <Reveal>
        <div className="card mx-auto max-w-5xl overflow-hidden px-6 py-16 text-center sm:py-20">
          <p className="font-mono text-[11px] tracking-[0.25em] text-muted">READY WHEN YOU ARE</p>
          <h2 className="mt-4 text-3xl font-semibold tracking-tight sm:text-5xl">Your AI Team Is Ready To Work.</h2>
          <Link href="/register" className="focus-ring group mt-8 inline-flex h-12 items-center gap-2 rounded-lg bg-fg px-6 text-sm font-medium text-bg transition hover:bg-[#e6e6e6]">
            Start Working Now <ArrowRight className="size-4 transition group-hover:translate-x-0.5" />
          </Link>
        </div>
      </Reveal>
    </section>
  );
}
