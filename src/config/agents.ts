// Client-safe static metadata for the six workers (identity, 3D appearance, labels).
export type AgentId = "raka" | "liana" | "misel" | "bima" | "kelly" | "dimas";
export const AGENT_IDS: AgentId[] = ["raka", "liana", "misel", "bima", "kelly", "dimas"];

export type AgentStatus =
  | "IDLE" | "THINKING" | "TYPING" | "READING" | "WORKING" | "TESTING" | "SUCCESS" | "ERROR" | "OFFLINE" | "QUEUED";

export interface AgentMeta {
  id: AgentId;
  code: string;
  name: string;
  role: string;
  short: string;
  workingLabel: string;
  activityVerb: string;
  outfit: "hoodie" | "blazer" | "casual" | "shirt" | "headset" | "vest";
  palette: { skin: string; hair: string; top: string; bottom: string; accent: string };
  desk: { x: number; z: number; rot: number };
}

export const AGENTS: AgentMeta[] = [
  {
    id: "raka", code: "01", name: "RAKA", role: "Frontend Coder", short: "HTML, CSS, JS, React & Next.js",
    workingLabel: "RAKA IS WRITING CODE...", activityVerb: "WRITING CODE", outfit: "hoodie",
    palette: { skin: "#d9d9d9", hair: "#1a1a1a", top: "#2b2b2b", bottom: "#1c1c1c", accent: "#f2f2f2" },
    desk: { x: -4.2, z: -2.0, rot: Math.PI },
  },
  {
    id: "liana", code: "02", name: "LIANA", role: "Bug Fixer & Debugging Engineer", short: "Deteksi & perbaikan bug",
    workingLabel: "LIANA IS FIXING BUGS...", activityVerb: "FIXING BUG", outfit: "blazer",
    palette: { skin: "#e3e3e3", hair: "#3a3a3a", top: "#111111", bottom: "#2a2a2a", accent: "#ffffff" },
    desk: { x: 0, z: -2.0, rot: Math.PI },
  },
  {
    id: "misel", code: "03", name: "MISEL", role: "3D Designer & UI/UX Specialist", short: "UI/UX, layout & 3D",
    workingLabel: "MISEL IS DESIGNING...", activityVerb: "DESIGNING UI", outfit: "casual",
    palette: { skin: "#d4d4d4", hair: "#efefef", top: "#5a5a5a", bottom: "#202020", accent: "#bdbdbd" },
    desk: { x: 4.2, z: -2.0, rot: Math.PI },
  },
  {
    id: "bima", code: "04", name: "BIMA", role: "Backend Engineer", short: "API, database & auth",
    workingLabel: "BIMA IS BUILDING BACKEND...", activityVerb: "BUILDING API", outfit: "shirt",
    palette: { skin: "#cfcfcf", hair: "#0f0f0f", top: "#e6e6e6", bottom: "#1e1e1e", accent: "#333333" },
    desk: { x: -4.2, z: 2.6, rot: Math.PI },
  },
  {
    id: "kelly", code: "05", name: "KELLY", role: "Conversation AI & AI Coordinator", short: "Koordinator tim & asisten",
    workingLabel: "KELLY IS THINKING...", activityVerb: "THINKING", outfit: "headset",
    palette: { skin: "#e0e0e0", hair: "#262626", top: "#8a8a8a", bottom: "#2c2c2c", accent: "#f5f5f5" },
    desk: { x: 0, z: 2.6, rot: Math.PI },
  },
  {
    id: "dimas", code: "06", name: "DIMAS", role: "QA Tester & Quality Assurance", short: "Pengujian & laporan QA",
    workingLabel: "DIMAS IS TESTING...", activityVerb: "TESTING WEBSITE", outfit: "vest",
    palette: { skin: "#d6d6d6", hair: "#4a4a4a", top: "#3d3d3d", bottom: "#151515", accent: "#d0d0d0" },
    desk: { x: 4.2, z: 2.6, rot: Math.PI },
  },
];

export const AGENT_MAP = Object.fromEntries(AGENTS.map((a) => [a.id, a])) as Record<AgentId, AgentMeta>;

export function statusLabel(agent: AgentMeta, status: AgentStatus, displayName?: string) {
  const n = displayName ?? agent.name;
  switch (status) {
    case "THINKING": return `${n} — THINKING`;
    case "TYPING": case "WORKING": return `${n} — ${agent.activityVerb}`;
    case "READING": return `${n} — READING FILES`;
    case "TESTING": return `${n} — TESTING`;
    case "SUCCESS": return `${n} — DONE`;
    case "ERROR": return `${n} — ERROR`;
    case "OFFLINE": return `${n} — OFFLINE`;
    case "QUEUED": return `${n} — QUEUED`;
    default: return `${n} — IDLE`;
  }
}

export const BUSY_STATUSES: AgentStatus[] = ["THINKING", "TYPING", "READING", "WORKING", "TESTING"];
