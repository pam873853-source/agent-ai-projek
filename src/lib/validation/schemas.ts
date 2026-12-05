import { z } from "zod";
import { PROVIDERS } from "@/config/providers";

const password = z.string().min(8, "Password minimal 8 karakter").max(128, "Password terlalu panjang");

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Nama minimal 2 karakter").max(80),
  username: z.string().trim().min(3, "Username minimal 3 karakter").max(32).regex(/^[a-zA-Z0-9_.-]+$/, "Username hanya huruf, angka, _ . -"),
  email: z.string().trim().toLowerCase().email("Email tidak valid").max(160),
  password,
});

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, "Username/email wajib diisi").max(160),
  password: z.string().min(1, "Password wajib diisi").max(128),
  adminOnly: z.boolean().optional(),
});

export const forgotSchema = z.object({ email: z.string().trim().toLowerCase().email("Email tidak valid") });
export const resetSchema = z.object({ token: z.string().min(20).max(200), password });
export const changePasswordSchema = z.object({ currentPassword: z.string().min(1).max(128), newPassword: password });
export const profileSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().email("Email tidak valid").max(160).optional().or(z.literal("")),
});

export const agentIdSchema = z.enum(["raka", "liana", "misel", "bima", "kelly", "dimas"]);
const providerSchema = z.enum(PROVIDERS);

export const chatSchema = z.object({
  conversationId: z.string().uuid().optional(),
  message: z.string().trim().min(1, "Pesan kosong").max(20000),
  agent: z.union([z.literal("auto"), agentIdSchema]).default("auto"),
  attachments: z.array(z.string().uuid()).max(10).default([]),
  projectId: z.string().uuid().optional(),
  regenerate: z.boolean().optional(),
  /** model AI pilihan pengguna per agent (dipilih di menu chat). Kosong = pakai konfigurasi admin. */
  modelOverrides: z.record(z.string(), z.object({ provider: providerSchema, model: z.string().trim().min(1).max(200) })).optional(),
});

export const agentConfigSchema = z.object({
  name: z.string().trim().min(2).max(24).optional(),
  enabled: z.boolean().optional(),
  provider: providerSchema.optional(),
  model: z.string().trim().min(1).max(120).optional(),
  temperature: z.number().min(0).max(2).optional(),
  maxTokens: z.number().int().min(64).max(64000).optional(),
  systemPrompt: z.string().max(20000).nullable().optional(),
  timeoutMs: z.number().int().min(5000).max(600000).optional(),
  fallbackProvider: providerSchema.nullable().optional(),
  fallbackModel: z.string().trim().max(120).nullable().optional(),
});

export const providerKeySchema = z.object({
  provider: providerSchema,
  apiKey: z.string().trim().min(10, "API key terlalu pendek").max(400).nullable(),
});

export const fileWriteSchema = z.object({
  path: z.string().trim().min(1).max(300),
  content: z.string().max(2_000_000),
});

export const projectSchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().max(500).optional(),
});
