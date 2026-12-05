import { describe, expect, it } from "vitest";
import { decryptSecret, encryptSecret, keyHint, sha256 } from "@/lib/security/crypto";

describe("crypto", () => {
  it("round-trips AES-256-GCM secrets and never stores plaintext", () => {
    const enc = encryptSecret("sk-test-1234567890");
    expect(enc).not.toContain("sk-test");
    expect(decryptSecret(enc)).toBe("sk-test-1234567890");
  });
  it("hints only show a few characters", () => expect(keyHint("sk-abcdefghijklmnop").length).toBeLessThan(12));
  it("sha256 is deterministic", () => expect(sha256("a")).toBe(sha256("a")));
});
