import "server-only";
import ts from "typescript";

export interface QaIssue { file: string; line?: number; severity: "error" | "warning"; rule: string; message: string }
export interface QaReport { checkedFiles: number; issues: QaIssue[]; errors: number; warnings: number; passed: boolean; summary: string }

const NODE_BUILTINS = new Set(["fs", "path", "os", "crypto", "http", "https", "url", "util", "stream", "events", "child_process", "zlib", "buffer", "net", "dns", "tls", "querystring", "assert", "readline", "worker_threads", "process"]);

function scriptKind(path: string) {
  if (path.endsWith(".tsx")) return ts.ScriptKind.TSX;
  if (path.endsWith(".ts") || path.endsWith(".mts") || path.endsWith(".cts")) return ts.ScriptKind.TS;
  if (path.endsWith(".jsx")) return ts.ScriptKind.JSX;
  return ts.ScriptKind.JS;
}

/**
 * Real static analysis (no user code is executed):
 * - JS/TS/JSX/TSX syntax via the TypeScript parser
 * - JSON validity, package.json dependency coverage for bare imports
 * - HTML structure, missing local assets, basic a11y/SEO
 * - CSS brace balance, PHP tag sanity, Python indentation mix
 */
export function runStaticChecks(files: { path: string; content: string; is_binary?: boolean }[]): QaReport {
  const issues: QaIssue[] = [];
  const paths = new Set(files.map((f) => f.path));
  const textFiles = files.filter((f) => !f.is_binary);
  let pkgDeps: Set<string> | null = null;
  const bareImports = new Map<string, string>();

  for (const f of textFiles) {
    const p = f.path.toLowerCase();
    try {
      if (/\.(m|c)?(j|t)sx?$/.test(p)) {
        const sf = ts.createSourceFile(f.path, f.content, ts.ScriptTarget.Latest, true, scriptKind(p));
        const diags = (sf as unknown as { parseDiagnostics: ts.Diagnostic[] }).parseDiagnostics ?? [];
        for (const d of diags.slice(0, 10)) {
          const line = d.start != null ? sf.getLineAndCharacterOfPosition(d.start).line + 1 : undefined;
          issues.push({ file: f.path, line, severity: "error", rule: "syntax", message: ts.flattenDiagnosticMessageText(d.messageText, "\n") });
        }
        sf.forEachChild(function visit(node) {
          if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
            const spec = node.moduleSpecifier.text;
            if (!spec.startsWith(".") && !spec.startsWith("/") && !spec.startsWith("@/") && !spec.startsWith("~/") && !spec.startsWith("node:")) {
              const name = spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0];
              if (!NODE_BUILTINS.has(name)) bareImports.set(name, f.path);
            }
          }
        });
        if (/console\.log\(/.test(f.content) && !p.includes("test")) {
          issues.push({ file: f.path, severity: "warning", rule: "console", message: "Masih ada console.log di kode produksi" });
        }
        if (/\b(sk-[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{30,})/.test(f.content)) {
          issues.push({ file: f.path, severity: "error", rule: "secret", message: "Terdeteksi pola API key tertulis di kode" });
        }
      } else if (p.endsWith(".json")) {
        const parsed = JSON.parse(f.content);
        if (p === "package.json" || p.endsWith("/package.json")) {
          pkgDeps = new Set([...Object.keys(parsed.dependencies ?? {}), ...Object.keys(parsed.devDependencies ?? {}), ...Object.keys(parsed.peerDependencies ?? {})]);
          if (!parsed.scripts || Object.keys(parsed.scripts).length === 0) {
            issues.push({ file: f.path, severity: "warning", rule: "package", message: "package.json tidak memiliki scripts (dev/build/start)" });
          }
        }
      } else if (/\.html?$/.test(p)) {
        const c = f.content;
        if (!/<!doctype html>/i.test(c)) issues.push({ file: f.path, severity: "warning", rule: "html", message: "Tidak ada <!DOCTYPE html>" });
        if (!/<title>[^<]+<\/title>/i.test(c)) issues.push({ file: f.path, severity: "warning", rule: "seo", message: "Tag <title> kosong/tidak ada" });
        if (!/<meta[^>]+name=["']viewport["']/i.test(c)) issues.push({ file: f.path, severity: "warning", rule: "responsive", message: "Meta viewport tidak ada (tidak responsif di mobile)" });
        for (const tag of ["div", "section", "main", "ul", "form", "script", "style"]) {
          const open = (c.match(new RegExp(`<${tag}[\\s>]`, "gi")) ?? []).length;
          const close = (c.match(new RegExp(`</${tag}>`, "gi")) ?? []).length;
          if (open !== close) issues.push({ file: f.path, severity: "error", rule: "html-structure", message: `Jumlah <${tag}> (${open}) tidak sama dengan </${tag}> (${close})` });
        }
        const lineAt = (idx: number) => c.slice(0, idx).split("\n").length;
        // inline <script> → real JavaScript syntax check (line numbers mapped back to the HTML file)
        for (const m of c.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
          const attrs = m[1], code = m[2];
          if (/\bsrc\s*=/i.test(attrs) || !code.trim()) continue;
          const type = /\btype\s*=\s*["']?([^"'\s>]+)/i.exec(attrs)?.[1]?.toLowerCase();
          if (type && !/^(module|text\/javascript|application\/javascript|text\/babel)$/.test(type)) continue;
          const startLine = lineAt(m.index! + m[0].indexOf(">") + 1);
          const sf = ts.createSourceFile("inline.js", code, ts.ScriptTarget.Latest, true, type === "text/babel" ? ts.ScriptKind.JSX : ts.ScriptKind.JS);
          const diags = (sf as unknown as { parseDiagnostics: ts.Diagnostic[] }).parseDiagnostics ?? [];
          for (const d of diags.slice(0, 10)) {
            const line = d.start != null ? startLine + sf.getLineAndCharacterOfPosition(d.start).line : startLine;
            issues.push({ file: f.path, line, severity: "error", rule: "js-syntax", message: `<script> inline: ${ts.flattenDiagnosticMessageText(d.messageText, "\n")}` });
          }
        }
        // inline <style> → brace balance
        for (const m of c.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) {
          const css = m[1].replace(/\/\*[\s\S]*?\*\//g, "");
          const o = (css.match(/\{/g) ?? []).length, cl = (css.match(/\}/g) ?? []).length;
          if (o !== cl) issues.push({ file: f.path, line: lineAt(m.index!), severity: "error", rule: "css-syntax", message: `<style> inline: kurung kurawal tidak seimbang ({=${o}, }=${cl})` });
        }
        // duplicate id="" attributes break getElementById / label for= / anchors
        const ids = new Map<string, number>();
        for (const m of c.matchAll(/\sid\s*=\s*["']([^"'{}$]+)["']/gi)) {
          if (ids.has(m[1])) issues.push({ file: f.path, line: lineAt(m.index!), severity: "error", rule: "duplicate-id", message: `id="${m[1]}" dipakai lebih dari sekali (pertama di baris ${ids.get(m[1])})` });
          else ids.set(m[1], lineAt(m.index!));
        }
        // getElementById / querySelector('#x') to ids that don't exist in the page
        const allScripts = [...c.matchAll(/<script\b(?![^>]*\bsrc\s*=)[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]).join("\n");
        const dynamicIds = /\.id\s*=|setAttribute\(\s*["']id["']|innerHTML|insertAdjacentHTML|createElement/.test(allScripts);
        if (!dynamicIds) {
          const missing = new Set<string>();
          for (const m of allScripts.matchAll(/getElementById\(\s*["']([\w-]+)["']\s*\)|querySelector(?:All)?\(\s*["']#([\w-]+)["']\s*\)/g)) {
            const id = m[1] ?? m[2];
            if (!ids.has(id)) missing.add(id);
          }
          for (const id of [...missing].slice(0, 20)) issues.push({ file: f.path, severity: "warning", rule: "missing-id", message: `Script mencari elemen #${id} tetapi tidak ada elemen dengan id="${id}"` });
        }
        const imgs = c.match(/<img\b[^>]*>/gi) ?? [];
        const noAlt = imgs.filter((i) => !/\balt=/i.test(i)).length;
        if (noAlt) issues.push({ file: f.path, severity: "warning", rule: "a11y", message: `${noAlt} <img> tanpa atribut alt` });
        const dir = f.path.includes("/") ? f.path.slice(0, f.path.lastIndexOf("/") + 1) : "";
        for (const m of c.matchAll(/(?:src|href)=["']([^"'#?]+)["']/gi)) {
          const ref = m[1];
          if (/^(https?:|mailto:|tel:|data:|javascript:|\/\/|#|\{)/i.test(ref) || ref.startsWith("/")) continue;
          const resolved = (dir + ref).replace(/\/\.\//g, "/").replace(/^\.\//, "");
          const norm = resolved.split("/").reduce<string[]>((acc, s) => (s === ".." ? acc.slice(0, -1) : s && s !== "." ? [...acc, s] : acc), []).join("/");
          if (/\.(css|js|png|jpe?g|svg|webp|gif|html?)$/i.test(ref) && !paths.has(norm)) {
            issues.push({ file: f.path, severity: "error", rule: "missing-asset", message: `Referensi ke file yang tidak ada: ${ref}` });
          }
        }
      } else if (p.endsWith(".css")) {
        const stripped = f.content.replace(/\/\*[\s\S]*?\*\//g, "");
        const open = (stripped.match(/\{/g) ?? []).length, close = (stripped.match(/\}/g) ?? []).length;
        if (open !== close) issues.push({ file: f.path, severity: "error", rule: "css-syntax", message: `Kurung kurawal tidak seimbang ({=${open}, }=${close})` });
      } else if (p.endsWith(".php")) {
        if (!f.content.includes("<?php") && !f.content.includes("<?=")) issues.push({ file: f.path, severity: "warning", rule: "php", message: "File PHP tanpa tag <?php" });
        const open = (f.content.match(/\{/g) ?? []).length, close = (f.content.match(/\}/g) ?? []).length;
        if (open !== close) issues.push({ file: f.path, severity: "error", rule: "php-syntax", message: `Kurung kurawal tidak seimbang ({=${open}, }=${close})` });
      } else if (p.endsWith(".py")) {
        const lines = f.content.split("\n");
        const tabs = lines.some((l) => /^\t+/.test(l)), spaces = lines.some((l) => /^ {2,}/.test(l));
        if (tabs && spaces) issues.push({ file: f.path, severity: "error", rule: "py-indent", message: "Campuran tab dan spasi untuk indentasi" });
        lines.forEach((l, i) => {
          if (/^\s*(def|class|if|elif|else|for|while|try|except|finally|with)\b[^#]*[^:\s]\s*$/.test(l) && !/[([{,\\]\s*$/.test(l)) {
            issues.push({ file: f.path, line: i + 1, severity: "warning", rule: "py-colon", message: "Kemungkinan kurang tanda ':' di akhir statement" });
          }
        });
      }
    } catch (e) {
      issues.push({ file: f.path, severity: "error", rule: "parse", message: (e as Error).message.slice(0, 200) });
    }
  }

  if (pkgDeps) {
    for (const [name, file] of bareImports) {
      if (!(pkgDeps as Set<string>).has(name)) {
        issues.push({ file, severity: "error", rule: "dependency", message: `Package "${name}" diimport tapi tidak ada di package.json` });
      }
    }
  }
  const errors = issues.filter((i) => i.severity === "error").length;
  const warnings = issues.length - errors;
  return {
    checkedFiles: textFiles.length, issues: issues.slice(0, 200), errors, warnings, passed: errors === 0,
    summary: `${textFiles.length} file diperiksa — ${errors} error, ${warnings} warning`,
  };
}

export function formatReport(r: QaReport) {
  const lines = [`Hasil static analysis: ${r.summary}`];
  for (const i of r.issues.slice(0, 60)) lines.push(`- [${i.severity.toUpperCase()}] ${i.file}${i.line ? `:${i.line}` : ""} (${i.rule}) ${i.message}`);
  return lines.join("\n");
}
