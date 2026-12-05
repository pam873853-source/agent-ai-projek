import "server-only";
import type { ChatMessage } from "@/lib/ai-providers";
import { runAgent } from "../runner";
import type { RunContext } from "../types";

export async function bimaBuild(ctx: RunContext, o: { request: string; instruction?: string; tree?: string; frontendNotes?: string; history?: ChatMessage[]; parentTaskId?: string | null; assignedBy?: string; partOfTeam?: boolean }) {
  const parts = [o.instruction ?? o.request];
  if (o.instruction) parts.push(`Permintaan asli pengguna: ${o.request}`);
  if (o.tree) parts.push(`--- FILE PROYEK SAAT INI (dibuat RAKA) ---\n${o.tree}`);
  if (o.frontendNotes) parts.push(`--- package.json saat ini ---\n${o.frontendNotes.slice(0, 4000)}`);
  return runAgent(ctx, {
    agentId: "bima",
    title: "Membangun backend & database",
    assignedBy: o.assignedBy ?? "user",
    parentTaskId: o.parentTaskId,
    history: o.history,
    workingPhase: "WORKING",
    extraSystem: o.partOfTeam
      ? "Kamu bekerja dalam tim dengan RAKA (frontend). Tambahkan file backend yang terintegrasi dengan struktur proyek yang ada. Jika mengubah package.json, tulis ulang file package.json LENGKAP termasuk dependency frontend yang sudah ada. Sertakan database/schema.sql dan .env.example."
      : undefined,
    prompt: parts.join("\n\n"),
  });
}
