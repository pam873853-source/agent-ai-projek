import { safeRelativePath } from "./files";

/**
 * SEARCH/REPLACE patches for large files.
 *
 * Models can't re-type a 200 KB file inside one answer (output-token limit), so for big files the agent sends only
 * the changed parts:
 *
 * ```html file=index.html
 * <<<<<<< SEARCH
 * (exact original lines)
 * =======
 * (replacement lines)
 * >>>>>>> REPLACE
 * ```
 *
 * The server applies them to the ORIGINAL file, so the saved result is always the complete file.
 */

export interface PatchHunk { search: string; replace: string }
export interface FilePatch { path: string; hunks: PatchHunk[] }
export interface FullFileBlock { path: string; content: string; language: string }

const FENCE = /^(`{3,})([\w+#.-]*)[ \t]+(?:file|path|filename)=["']?([^\s"'`]+)["']?[^\n]*\n([\s\S]*?)^\1[ \t]*$/gm;
const HUNK = /^<{5,9} ?SEARCH[^\n]*\n([\s\S]*?)^={5,9}[ \t]*\n([\s\S]*?)^>{5,9} ?REPLACE[^\n]*$/gm;

export const isPatchBody = (body: string) => /^<{5,9} ?SEARCH/m.test(body) && /^>{5,9} ?REPLACE/m.test(body);

/** Splits agent output into full-file blocks and SEARCH/REPLACE patches (multiple patch blocks per file are merged). */
export function parseAgentEdits(text: string): { files: FullFileBlock[]; patches: FilePatch[] } {
  const files = new Map<string, FullFileBlock>();
  const patches = new Map<string, FilePatch>();
  let m: RegExpExecArray | null;
  FENCE.lastIndex = 0;
  while ((m = FENCE.exec(text))) {
    const path = safeRelativePath(m[3]);
    if (!path) continue;
    const body = m[4];
    if (isPatchBody(body)) {
      const fp = patches.get(path) ?? { path, hunks: [] };
      let h: RegExpExecArray | null;
      HUNK.lastIndex = 0;
      while ((h = HUNK.exec(body))) fp.hunks.push({ search: h[1].replace(/\n$/, ""), replace: h[2].replace(/\n$/, "") });
      if (fp.hunks.length) patches.set(path, fp);
    } else {
      files.set(path, { path, content: body.replace(/\n$/, "") + "\n", language: m[2] || "" });
    }
  }
  return { files: [...files.values()], patches: [...patches.values()] };
}

export interface ApplyResult { content: string; applied: number; failed: PatchHunk[] }

const norm = (l: string) => l.trim().replace(/\s+/g, " ");

/** Finds `search` lines inside `lines` ignoring indentation / inner whitespace differences. Returns [start, endExclusive]. */
function fuzzyFind(lines: string[], search: string[], from: number): [number, number] | null {
  const s = search.map(norm);
  while (s.length && !s[0]) { s.shift(); }
  while (s.length && !s[s.length - 1]) { s.pop(); }
  if (!s.length) return null;
  const scan = (start: number, end: number) => {
    for (let i = start; i <= end - s.length; i++) {
      let ok = true;
      for (let j = 0; j < s.length; j++) if (norm(lines[i + j]) !== s[j]) { ok = false; break; }
      if (ok) return [i, i + s.length] as [number, number];
    }
    return null;
  };
  return scan(from, lines.length) ?? scan(0, lines.length);
}

/** Applies hunks in order. Exact match first, then a whitespace-tolerant line match. Unmatched hunks are reported. */
export function applyPatch(original: string, hunks: PatchHunk[]): ApplyResult {
  const crlf = original.includes("\r\n");
  let content = crlf ? original.replace(/\r\n/g, "\n") : original;
  const failed: PatchHunk[] = [];
  let applied = 0;
  let cursor = 0;
  for (const h of hunks) {
    const search = h.search.replace(/\r\n/g, "\n");
    const replace = h.replace.replace(/\r\n/g, "\n");
    if (!search.trim()) { failed.push(h); continue; }
    let idx = content.indexOf(search, cursor);
    if (idx < 0) idx = content.indexOf(search);
    if (idx >= 0) {
      content = content.slice(0, idx) + replace + content.slice(idx + search.length);
      cursor = idx + replace.length;
      applied++;
      continue;
    }
    const lines = content.split("\n");
    const fromLine = content.slice(0, cursor).split("\n").length - 1;
    const hit = fuzzyFind(lines, search.split("\n"), fromLine);
    if (!hit) { failed.push(h); continue; }
    const rep = replace === "" ? [] : replace.split("\n");
    lines.splice(hit[0], hit[1] - hit[0], ...rep);
    content = lines.join("\n");
    cursor = lines.slice(0, hit[0] + rep.length).join("\n").length;
    applied++;
  }
  return { content: crlf ? content.replace(/\n/g, "\r\n") : content, applied, failed };
}

/** Returns ±radius original lines around the best guess for where a failed hunk was meant to apply (to help the model retry). */
export function excerptAround(content: string, search: string, radius = 30): { range: string; text: string } | null {
  const lines = content.split(/\r?\n/);
  const probes = search.split("\n").map(norm).filter((l) => l.length >= 8).slice(0, 5);
  for (const p of probes) {
    let j = lines.findIndex((l) => norm(l) === p);
    if (j < 0) j = lines.findIndex((l) => norm(l).includes(p));
    if (j >= 0) {
      const a = Math.max(0, j - radius), b = Math.min(lines.length, j + radius);
      return { range: `baris ${a + 1}–${b}`, text: lines.slice(a, b).join("\n") };
    }
  }
  return null;
}
