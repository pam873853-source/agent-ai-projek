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

describe("Dimas/Liana HTML checks", () => {
  it("finds inline <script> syntax errors with the correct HTML line, duplicate ids and missing ids", () => {
    const html = `<!DOCTYPE html>\n<html><head><title>T</title><meta name="viewport" content="width=device-width"></head>\n<body>\n<div id="a"></div>\n<div id="a"></div>\n<script>\nconst x = ;\ndocument.getElementById("nope");\n</script>\n</body></html>\n`;
    const r = runStaticChecks([{ path: "index.html", content: html }]);
    const syntax = r.issues.find((i) => i.rule === "js-syntax");
    expect(syntax?.line).toBe(7);
    expect(r.issues.some((i) => i.rule === "duplicate-id")).toBe(true);
    expect(r.issues.some((i) => i.rule === "missing-id" && i.message.includes("#nope"))).toBe(true);
  });
});
