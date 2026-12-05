import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { extractZipSafely } from "@/lib/security/zip";

async function make(entries: Record<string, string>) {
  const z = new JSZip();
  for (const [k, v] of Object.entries(entries)) z.file(k, v);
  return Buffer.from(await z.generateAsync({ type: "uint8array" }));
}

describe("extractZipSafely", () => {
  it("extracts text files and strips a common root folder", async () => {
    const r = await extractZipSafely(await make({ "app/src/a.ts": "export {}", "app/package.json": "{}" }));
    expect(r.files.map((f) => f.path).sort()).toEqual(["package.json", "src/a.ts"]);
  });
  it("skips dependency folders", async () => {
    const r = await extractZipSafely(await make({ "a.ts": "1", "node_modules/x/index.js": "1" }));
    expect(r.files.map((f) => f.path)).toEqual(["a.ts"]);
  });
});
