import "server-only";
import type { ChatMessage } from "@/lib/ai-providers";
import { runAgent } from "../runner";
import type { RunContext } from "../types";

export interface KellyPlan {
  reply: string;
  projectName: string;
  needsBackend: boolean;
  tasks: { misel: string; raka: string; bima: string; dimas: string };
}

export function defaultPlan(request: string): KellyPlan {
  return {
    reply: "Baik! Saya akan membagi pekerjaan kepada tim.",
    projectName: request.replace(/[^a-zA-Z0-9 ]/g, " ").trim().split(/\s+/).slice(0, 4).join("-").toLowerCase() || "my-website",
    needsBackend: true,
    tasks: {
      misel: `Buat rancangan UI/UX lengkap untuk: ${request}`,
      raka: `Implementasikan frontend sesuai rancangan Misel untuk: ${request}`,
      bima: `Buat backend (API, database, autentikasi bila perlu) untuk: ${request}`,
      dimas: "Uji seluruh file proyek dan laporkan bug.",
    },
  };
}

function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const raw = fenced ? fenced[1] : text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  return JSON.parse(raw);
}

/** Kelly analyses the request with her LLM and produces a delegation plan. */
export async function kellyPlan(ctx: RunContext, request: string, history: ChatMessage[]) {
  const res = await runAgent(ctx, {
    agentId: "kelly",
    title: "Menganalisis kebutuhan & membagi tugas",
    assignedBy: "user",
    stream: false,
    saveMessage: false,
    workingPhase: "THINKING",
    history,
    extraSystem: `MODE: PERENCANAAN. Balas HANYA dengan JSON valid (tanpa teks lain) dengan bentuk:
{"reply":"kalimat ramah singkat untuk pengguna","projectName":"nama-folder-kebab-case","needsBackend":true,"tasks":{"misel":"instruksi desain spesifik","raka":"instruksi frontend spesifik","bima":"instruksi backend spesifik","dimas":"fokus pengujian"}}`,
    prompt: `Permintaan pengguna:\n${request}`,
  });
  if (!res.ok) return { plan: defaultPlan(request), res, fromLlm: false };
  try {
    const j = extractJson(res.text) as Partial<KellyPlan>;
    const d = defaultPlan(request);
    const plan: KellyPlan = {
      reply: String(j.reply ?? d.reply),
      projectName: String(j.projectName ?? d.projectName).toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").slice(0, 40) || d.projectName,
      needsBackend: j.needsBackend !== false,
      tasks: { ...d.tasks, ...(j.tasks ?? {}) },
    };
    return { plan, res, fromLlm: true };
  } catch {
    return { plan: defaultPlan(request), res, fromLlm: false };
  }
}

export async function kellyChat(ctx: RunContext, prompt: string, history: ChatMessage[], images?: { mimeType: string; base64: string }[]) {
  return runAgent(ctx, { agentId: "kelly", title: "Mengobrol dengan pengguna", prompt, history, images, workingPhase: "TYPING" });
}

export async function kellySummary(ctx: RunContext, request: string, report: string, parentTaskId: string | null) {
  return runAgent(ctx, {
    agentId: "kelly",
    title: "Merangkum hasil kerja tim",
    assignedBy: "system",
    parentTaskId,
    extraSystem: "MODE: LAPORAN. Rangkum hasil kerja tim secara jujur dan ringkas (maks 200 kata). Sebutkan apa yang berhasil, apa yang gagal, file yang dihasilkan, dan langkah berikutnya. Jangan menambahkan klaim yang tidak ada di data.",
    prompt: `Permintaan awal: ${request}\n\nData progres tim (dari sistem):\n${report}`,
  });
}
