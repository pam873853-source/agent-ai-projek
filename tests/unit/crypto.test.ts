import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret, keyHint, sha256 } from "@/lib/security/crypto";

describe("crypto", () => {
  it("round-trips AES-256-GCM secrets and never stores plaintext", () => {
    const enc = encryptSecret("sk-test-1234567890");
    expect(enc).not.toContain("sk-test");
    expect(decryptSecret(enc)).toBe("sk-test-1234567890");
  });
  it("decrypts values saved with the legacy AUTH_SECRET key after ENCRYPTION_KEY is added", () => {
    const enc = process.env.ENCRYPTION_KEY;
    delete process.env.ENCRYPTION_KEY;
    const legacy = encryptSecret("sk-legacy-abcdef");
    process.env.ENCRYPTION_KEY = enc;
    expect(decryptSecret(legacy)).toBe("sk-legacy-abcdef");
  });
  it("rejects a too-short ENCRYPTION_KEY", () => {
    const enc = process.env.ENCRYPTION_KEY;
    process.env.ENCRYPTION_KEY = "short";
    expect(() => encryptSecret("x")).toThrow(/ENCRYPTION_KEY/);
    process.env.ENCRYPTION_KEY = enc;
  });
  it("hints only show a few characters", () => expect(keyHint("sk-abcdefghijklmnop").length).toBeLessThan(12));
  it("sha256 is deterministic", () => expect(sha256("a")).toBe(sha256("a")));
});
