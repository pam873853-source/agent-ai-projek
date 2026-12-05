import type { AgentId } from "@/config/agents";

export type Intent = "build_project" | "fix" | "test" | "design" | "backend" | "frontend" | "chat";

export interface RouteDecision { intent: Intent; agents: AgentId[]; reason: string; url?: string }

const RX = {
  fix: /\b(perbaiki|benerin|betulin|fix|bug|bugs|error|eror|debug|debugging|exception|traceback|stack ?trace|syntax ?error|crash|tidak (jalan|berfungsi|bisa)|gak (jalan|bisa)|ga (jalan|bisa)|undefined is not|cannot read|failed to compile)\b/i,
  test: /\b(uji|ujikan|menguji|pengujian|test|testing|tes|qa|quality assurance|lighthouse|cek (website|situs|web)|periksa (website|situs|web)|audit)\b/i,
  build: /\b(buat(kan)?|bikin(in|kan)?|bangun(kan)?|create|build|generate|kembangkan)\b[\s\S]{0,60}\b(website|web ?app|aplikasi|app|toko online|e-?commerce|landing ?page|portal|sistem|platform|marketplace|blog|company profile|proyek|project)\b/i,
  design: /\b(desain|design|ui\/?ux|ux|ui|layout|mockup|wireframe|palet|palette|warna|tipografi|typography|tampilan|karakter 3d|3d|figma|redesign)\b/i,
  backend: /\b(rest ?api|api|backend|back-end|database|basis data|endpoint|crud|autentikasi|authentication|auth|login system|sistem login|session|server|postgres(ql)?|mysql|sql|prisma|middleware|upload file)\b/i,
  frontend: /\b(html|css|javascript|js|typescript|react|next\.?js|komponen|component|frontend|front-end|halaman|navbar|navigasi|tailwind|responsive|responsif)\b/i,
  url: /\bhttps?:\/\/[^\s<>"')]+/i,
};

/** Rule-based intent router (fast, deterministic). Kelly refines multi-agent plans with the LLM. */
export function routeMessage(text: string, ctx: { hasZip?: boolean; hasImage?: boolean; hasCode?: boolean; hasProject?: boolean } = {}): RouteDecision {
  const t = text.toLowerCase();
  const url = text.match(RX.url)?.[0];
  if (RX.fix.test(t) || (ctx.hasZip && !RX.test.test(t) && !RX.build.test(t)) || (ctx.hasCode && /\?|kenapa|why/.test(t))) {
    const agents: AgentId[] = ctx.hasZip || ctx.hasProject ? ["liana", "dimas"] : ["liana"];
    return { intent: "fix", agents, reason: "Permintaan perbaikan bug/error → LIANA" + (agents.length > 1 ? ", lalu DIMAS menguji ulang" : "") };
  }
  if (RX.test.test(t) || (url && /cek|periksa|check|lihat/.test(t))) {
    return { intent: "test", agents: ["dimas"], reason: "Permintaan pengujian → DIMAS", url };
  }
  if (RX.build.test(t)) {
    return { intent: "build_project", agents: ["kelly", "misel", "raka", "bima", "dimas"], reason: "Permintaan membangun proyek → KELLY membagi tugas ke tim" };
  }
  if (RX.design.test(t) || (ctx.hasImage && !RX.backend.test(t))) return { intent: "design", agents: ["misel"], reason: "Permintaan desain UI/UX → MISEL" };
  if (RX.backend.test(t)) return { intent: "backend", agents: ["bima"], reason: "Permintaan backend/API/database → BIMA" };
  if (RX.frontend.test(t)) return { intent: "frontend", agents: ["raka"], reason: "Permintaan kode frontend → RAKA" };
  return { intent: "chat", agents: ["kelly"], reason: "Percakapan umum → KELLY" };
}

export function directRoute(agent: AgentId): RouteDecision {
  const intents: Record<AgentId, Intent> = { raka: "frontend", liana: "fix", misel: "design", bima: "backend", kelly: "chat", dimas: "test" };
  return { intent: intents[agent], agents: [agent], reason: `Dipilih manual oleh pengguna → ${agent.toUpperCase()}` };
}
