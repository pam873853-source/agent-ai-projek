import { describe, expect, it } from "vitest";
import { runStaticChecks } from "@/lib/qa/static-checks";

describe("Dimas static checks", () => {
  it("finds syntax errors in TypeScript", () => {
    const r = runStaticChecks([{ path: "src/a.ts", content: "export const a = (;" }]);
    expect(r.errors).toBeGreaterThan(0);
    expect(r.passed).toBe(false);
  });
  it("flags invalid JSON", () => expect(runStaticChecks([{ path: "package.json", content: "{ bad" }]).errors).toBeGreaterThan(0));
  it("passes clean code", () => expect(runStaticChecks([{ path: "src/ok.ts", content: "export const ok = 1;\n" }]).errors).toBe(0));
});
