"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { MessageSquare, X } from "lucide-react";
import { AGENT_MAP, BUSY_STATUSES, type AgentId, type AgentStatus } from "@/config/agents";
import type { OfficeAgentState } from "./OfficeScene";

const OfficeScene = dynamic(() => import("./OfficeScene"), {
  ssr: false,
  loading: () => <div className="grid h-full w-full place-items-center"><div className="skeleton h-full w-full rounded-none" /></div>,
});

export interface PublicAgent { id: AgentId; name: string; role: string; enabled: boolean; status: AgentStatus; progress: number; activeTasks: number; taskTitle?: string | null }

const DESCRIPTIONS: Record<AgentId, string> = {
  raka: "Menulis HTML, CSS, JavaScript, React dan Next.js dari nol. Membuat komponen, halaman, struktur folder, dan desain responsif.",
  liana: "Membaca ZIP proyek, log, dan screenshot error. Menemukan akar masalah lalu menghasilkan file perbaikan yang dapat diunduh.",
  misel: "Merancang UI/UX, dashboard, design system, animasi, dan karakter 3D. Menyerahkan rancangan ke Raka untuk diimplementasikan.",
  bima: "Membangun REST API, database PostgreSQL, autentikasi, session, CRUD, middleware, dan upload file.",
  kelly: "Pintu utama Anda. Memahami perintah, membagi pekerjaan ke tim, mengawasi progres, dan merangkum hasil.",
  dimas: "Menjalankan static analysis & pengujian HTTP nyata, membuat laporan QA, dan mengirim bug ke Liana.",
};

/** Interactive 3D office. Status comes from the backend (live tasks), polled from the public status endpoint or passed in. */
export function Office({ live, height = "h-[560px]", chatHref = "/workspace" }: { live?: PublicAgent[]; height?: string; chatHref?: string }) {
  const [agents, setAgents] = useState<PublicAgent[]>(live ?? []);
  const [selected, setSelected] = useState<AgentId | null>(null);
  const [system, setSystem] = useState<string>("ONLINE");

  useEffect(() => { if (live) setAgents(live); }, [live]);
  useEffect(() => {
    if (live) return;
    let stop = false;
    const load = async () => {
      try {
        const r = await fetch("/api/agents/status", { cache: "no-store" });
        const d = await r.json();
        if (!stop) { setAgents(d.agents ?? []); setSystem(d.system ?? "ONLINE"); }
      } catch { /* keep last state */ }
    };
    load();
    const id = setInterval(load, 3000);
    return () => { stop = true; clearInterval(id); };
  }, [live]);

  const states: OfficeAgentState[] = agents.map((a) => ({ id: a.id, name: a.name, status: a.status }));
  const sel = selected ? agents.find((a) => a.id === selected) : null;
  const meta = selected ? AGENT_MAP[selected] : null;

  return (
    <div className={`relative w-full overflow-hidden rounded-2xl border border-line bg-bg ${height}`}>
      <OfficeScene agents={states} selected={selected} onSelect={setSelected} />
      <div className="pointer-events-none absolute left-4 top-4 flex flex-wrap items-center gap-2">
        <span className="glass rounded-md border border-line px-2 py-1 font-mono text-[10px] tracking-widest text-muted">3D PIXEL OFFICE</span>
        <span className="glass rounded-md border border-line px-2 py-1 font-mono text-[10px] tracking-widest">
          {agents.filter((a) => BUSY_STATUSES.includes(a.status)).length}/6 ACTIVE · SYSTEM {system}
        </span>
      </div>
      {!selected && <p className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 whitespace-nowrap text-xs text-muted">Klik karakter untuk berkenalan · drag untuk memutar</p>}
      <AnimatePresence>
        {meta && (
          <motion.aside key={meta.id} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 24 }}
            className="glass absolute inset-x-3 bottom-3 rounded-xl border border-line p-4 sm:inset-x-auto sm:right-4 sm:top-4 sm:bottom-auto sm:w-80">
            <div className="flex items-start justify-between">
              <div>
                <p className="font-mono text-[10px] tracking-widest text-muted">WORKER {meta.code}</p>
                <h3 className="text-lg font-semibold tracking-tight">{sel?.name ?? meta.name}</h3>
                <p className="text-xs text-muted">{meta.role}</p>
              </div>
              <button onClick={() => setSelected(null)} className="focus-ring rounded p-1 text-muted hover:text-fg" aria-label="Tutup"><X className="size-4" /></button>
            </div>
            <dl className="mt-3 space-y-2 text-xs">
              <div className="flex justify-between gap-2"><dt className="text-muted">Status</dt><dd className="font-mono font-semibold">{sel ? sel.status : "—"}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-muted">Tugas</dt><dd className="truncate text-right">{sel?.taskTitle ?? (sel && BUSY_STATUSES.includes(sel.status) ? meta.workingLabel : "Menunggu tugas")}</dd></div>
              {sel && sel.activeTasks > 0 && <div className="flex justify-between"><dt className="text-muted">Tugas aktif</dt><dd>{sel.activeTasks}</dd></div>}
            </dl>
            <p className="mt-3 text-xs leading-relaxed text-muted">{DESCRIPTIONS[meta.id]}</p>
            <Link href={`${chatHref}?agent=${meta.id}`} className="focus-ring mt-4 flex h-9 items-center justify-center gap-2 rounded-lg bg-fg text-sm font-medium text-bg transition hover:bg-[#e6e6e6]">
              <MessageSquare className="size-4" /> Chat With Agent
            </Link>
          </motion.aside>
        )}
      </AnimatePresence>
    </div>
  );
}
