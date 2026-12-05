import { describe, expect, it } from "vitest";
import { parseFileBlocks, safeRelativePath } from "@/lib/files";

describe("safeRelativePath", () => {
  it("accepts normal paths", () => expect(safeRelativePath("src/app/page.tsx")).toBe("src/app/page.tsx"));
  it("normalises ./ and backslashes", () => expect(safeRelativePath(".\\src\\a.ts")).toBe("src/a.ts"));
  it("rejects traversal", () => expect(safeRelativePath("../etc/passwd")).toBeNull());
  it("rejects absolute paths", () => { expect(safeRelativePath("/etc/passwd")).toBeNull(); expect(safeRelativePath("C:/x")).toBeNull(); });
  it("rejects null bytes", () => expect(safeRelativePath("a\0b")).toBeNull());
});

describe("parseFileBlocks", () => {
  it("extracts files from fenced blocks with file=", () => {
    const md = "Berikut file:\n```tsx file=src/Button.tsx\nexport const B = () => null;\n```\n\n```css path=\"styles/a.css\"\n.a{}\n```";
    const files = parseFileBlocks(md);
    expect(files.map((f) => f.path)).toEqual(["src/Button.tsx", "styles/a.css"]);
    expect(files[0].content).toContain("export const B");
  });
  it("ignores unsafe paths", () => expect(parseFileBlocks("```js file=../x.js\n1\n```")).toHaveLength(0));
});
