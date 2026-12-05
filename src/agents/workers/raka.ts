import "server-only";
import type { ChatMessage, ImagePart } from "@/lib/ai-providers";
import { runAgent } from "../runner";
import type { RunContext } from "../types";

export async function rakaBuild(ctx: RunContext, o: { request: string; instruction?: string; design?: string; tree?: string; history?: ChatMessage[]; images?: ImagePart[]; parentTaskId?: string | null; assignedBy?: string; partOfTeam?: boolean }) {
  const parts = [o.instruction ?? o.request];
  if (o.instruction) parts.push(`Permintaan asli pengguna: ${o.request}`);
  if (o.design) parts.push(`--- RANCANGAN DARI MISEL ---\n${o.design.slice(0, 16000)}`);
  if (o.tree) parts.push(`--- FILE PROYEK SAAT INI ---\n${o.tree}`);
  return runAgent(ctx, {
    agentId: "raka",
    title: "Membuat frontend",
    assignedBy: o.assignedBy ?? "user",
    parentTaskId: o.parentTaskId,
    history: o.history,
    images: o.images,
    workingPhase: "TYPING",
    extraSystem: o.partOfTeam
      ? "Kamu bekerja dalam tim: BIMA akan membuat backend (folder api/ atau app/api/ dan lib/db). Fokus pada frontend, struktur folder, package.json, README singkat. Buat kode yang lengkap namun ringkas agar muat dalam batas output."
      : undefined,
    prompt: parts.join("\n\n"),
  });
}
