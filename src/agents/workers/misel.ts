import "server-only";
import type { ChatMessage, ImagePart } from "@/lib/ai-providers";
import { runAgent } from "../runner";
import type { RunContext } from "../types";

export async function miselDesign(ctx: RunContext, o: { request: string; instruction?: string; images?: ImagePart[]; history?: ChatMessage[]; parentTaskId?: string | null; assignedBy?: string; handoffToRaka?: boolean }) {
  return runAgent(ctx, {
    agentId: "misel",
    title: o.images?.length ? "Menganalisis screenshot & membuat rancangan UI/UX" : "Membuat rancangan UI/UX",
    assignedBy: o.assignedBy ?? "user",
    parentTaskId: o.parentTaskId,
    history: o.history,
    images: o.images,
    workingPhase: "WORKING",
    extraSystem: o.handoffToRaka
      ? "Rancangan ini akan langsung diserahkan ke RAKA untuk implementasi. Buat spesifikasi yang konkret: daftar halaman/route, komponen, design tokens, dan perilaku responsif. Maksimal ~900 kata."
      : undefined,
    prompt: [o.instruction ?? o.request, o.instruction ? `\nPermintaan asli pengguna: ${o.request}` : ""].join(""),
  });
}
