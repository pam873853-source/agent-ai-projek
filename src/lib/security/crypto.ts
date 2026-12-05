import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";

export function sha256(input: string | Buffer) {
  return createHash("sha256").update(input).digest("hex");
}

export function randomToken(bytes = 32) {
  return randomBytes(bytes).toString("base64url");
}

export function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Key for AES-256-GCM encryption of provider API keys stored in the database.
 * ENCRYPTION_KEY is preferred (separate from AUTH_SECRET so sessions and stored secrets can be rotated independently).
 * Accepted formats: 64 hex chars (32 bytes), base64 of 32 bytes, or any passphrase of at least 32 chars (hashed with SHA-256).
 * If ENCRYPTION_KEY is empty, AUTH_SECRET is used as a fallback (legacy / backward compatible).
 */
function deriveKey(secret: string) {
  if (/^[0-9a-fA-F]{64}$/.test(secret)) return Buffer.from(secret, "hex");
  const b64 = /^[A-Za-z0-9+/_-]+={0,2}$/.test(secret) ? Buffer.from(secret, "base64") : null;
  if (b64 && b64.length === 32) return b64;
  return createHash("sha256").update(`agent-ai:secrets:${secret}`).digest();
}

function primaryKey() {
  const enc = process.env.ENCRYPTION_KEY?.trim();
  if (enc) {
    if (enc.length < 32) throw new Error("ENCRYPTION_KEY minimal 32 karakter (generate: openssl rand -hex 32)");
    return deriveKey(enc);
  }
  return legacyKey();
}

function legacyKey() {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 16) throw new Error("ENCRYPTION_KEY atau AUTH_SECRET harus diatur");
  return createHash("sha256").update(`agent-ai:secrets:${secret}`).digest();
}

function decryptWith(key: Buffer, payload: string) {
  const [iv, tag, data] = payload.split(".");
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8");
}

/** AES-256-GCM. Output: base64(iv).base64(tag).base64(ciphertext) */
export function encryptSecret(plain: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", primaryKey(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [iv.toString("base64"), cipher.getAuthTag().toString("base64"), enc.toString("base64")].join(".");
}

/** Decrypts with ENCRYPTION_KEY; falls back to the AUTH_SECRET-derived key for values saved before ENCRYPTION_KEY was set. */
export function decryptSecret(payload: string) {
  try {
    return decryptWith(primaryKey(), payload);
  } catch (e) {
    if (!process.env.ENCRYPTION_KEY?.trim() || !process.env.AUTH_SECRET) throw e;
    return decryptWith(legacyKey(), payload);
  }
}

export function keyHint(key: string) {
  return key.length <= 8 ? "••••" : `${key.slice(0, 3)}…${key.slice(-4)}`;
}
