import { describe, expect, it } from "vitest";
import { applyPatch, excerptAround, parseAgentEdits } from "@/lib/patches";
import { selectRelevantFiles } from "@/agents/workers/liana";

const bigHtml = () => {
  const rows = Array.from({ length: 4000 }, (_, i) => `    <li class="item">Item nomor ${i} dengan teks panjang agar file besar</li>`).join("\n");
  return `<!DOCTYPE html>\n<html>\n<head><title>Toko</title></head>\n<body>\n  <ul>\n${rows}\n  </ul>\n  <button id="buy">Beli</button>\n  <script>\n    document.getElementById("buyy").addEventListener("click", () => {\n      alert("ok")\n    });\n  </script>\n</body>\n</html>\n`;
};

describe("parseAgentEdits", () => {
  it("separates SEARCH/REPLACE patches from full files", () => {
    const text = [
      "## Perbaikan",
      "```html file=index.html",
      "<<<<<<< SEARCH",
      'document.getElementById("buyy")',
      "=======",
      'document.getElementById("buy")',
      ">>>>>>> REPLACE",
      "```",
      "```css file=style.css",
      "body { margin: 0 }",
      "```",
    ].join("\n");
    const { files, patches } = parseAgentEdits(text);
    expect(files.map((f) => f.path)).toEqual(["style.css"]);
    expect(patches).toHaveLength(1);
    expect(patches[0].hunks[0]).toEqual({ search: 'document.getElementById("buyy")', replace: 'document.getElementById("buy")' });
  });
});

describe("applyPatch", () => {
  it("keeps a 200+ KB file complete and only changes the patched part", () => {
    const orig = bigHtml();
    expect(orig.length).toBeGreaterThan(200_000);
    const r = applyPatch(orig, [{ search: 'document.getElementById("buyy")', replace: 'document.getElementById("buy")' }]);
    expect(r.failed).toHaveLength(0);
    expect(r.applied).toBe(1);
    expect(r.content.length).toBe(orig.length - 1);
    expect(r.content).toContain("Item nomor 3999");
    expect(r.content).not.toContain("buyy");
  });

  it("matches even when indentation differs", () => {
    const orig = "function a() {\n    if (x) {\n        return 1\n    }\n}\n";
    const r = applyPatch(orig, [{ search: "if (x) {\n  return 1\n}", replace: "    if (x) {\n        return 2;\n    }" }]);
    expect(r.failed).toHaveLength(0);
    expect(r.content).toBe("function a() {\n    if (x) {\n        return 2;\n    }\n}\n");
  });

  it("supports deletions and CRLF files", () => {
    const orig = "a\r\nconsole.log(1)\r\nb\r\n";
    const r = applyPatch(orig, [{ search: "console.log(1)\n", replace: "" }]);
    expect(r.content).toBe("a\r\nb\r\n");
  });

  it("reports hunks that don't match instead of guessing", () => {
    const r = applyPatch("hello\n", [{ search: "tidak ada", replace: "x" }]);
    expect(r.applied).toBe(0);
    expect(r.failed).toHaveLength(1);
  });

  it("finds an excerpt to help the model retry", () => {
    const ex = excerptAround(bigHtml(), '  document.getElementById("buyy").addEventListener("click", () => {  ');
    expect(ex?.text).toContain('id="buy"');
  });
});

describe("selectRelevantFiles", () => {
  it("always reads uploaded focus files in full, even above the budget", () => {
    const big = { path: "index.html", content: "x".repeat(500_000), is_binary: false };
    const small = { path: "a.js", content: "y".repeat(100), is_binary: false };
    const picked = selectRelevantFiles([small, big], "tolong perbaiki", null, ["index.html"], 400_000);
    expect(picked[0].path).toBe("index.html");
    expect(picked[0].content.length).toBe(500_000);
  });
});
