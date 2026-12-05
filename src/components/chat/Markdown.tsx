"use client";
import { memo, useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import hljs from "highlight.js/lib/common";
import { Check, Copy, Download, FileCode2 } from "lucide-react";

type Seg = { kind: "text"; text: string } | { kind: "code"; lang: string; file: string | null; code: string; open: boolean };

/** Splits markdown into text + fenced code segments (supports ```lang file=path and unterminated fences while streaming). */
export function splitSegments(src: string): Seg[] {
  const out: Seg[] = [];
  const lines = src.split("\n");
  let buf: string[] = [];
  let code: { lang: string; file: string | null; lines: string[] } | null = null;
  for (const line of lines) {
    if (!code) {
      const m = line.match(/^\s*```(.*)$/);
      if (m) {
        if (buf.length) out.push({ kind: "text", text: buf.join("\n") });
        buf = [];
        const info = m[1].trim();
        const fileMatch = info.match(/(?:file|path|filename)=["']?([^\s"']+)/);
        code = { lang: (info.split(/\s+/)[0] ?? "").replace(/[^\w+#-]/g, ""), file: fileMatch?.[1] ?? null, lines: [] };
      } else buf.push(line);
    } else if (/^\s*```\s*$/.test(line)) {
      out.push({ kind: "code", lang: code.lang, file: code.file, code: code.lines.join("\n"), open: false });
      code = null;
    } else code.lines.push(line);
  }
  if (code) out.push({ kind: "code", lang: code.lang, file: code.file, code: code.lines.join("\n"), open: true });
  else if (buf.length) out.push({ kind: "text", text: buf.join("\n") });
  return out;
}

function CodeBlock({ lang, file, code }: { lang: string; file: string | null; code: string }) {
  const [copied, setCopied] = useState(false);
  const html = useMemo(() => {
    try { return lang && hljs.getLanguage(lang) ? hljs.highlight(code, { language: lang }).value : hljs.highlightAuto(code).value; }
    catch { return code.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!); }
  }, [code, lang]);
  const copy = async () => { await navigator.clipboard.writeText(code); setCopied(true); setTimeout(() => setCopied(false), 1500); };
  const download = () => {
    const name = file?.split("/").pop() || `snippet.${lang || "txt"}`;
    const url = URL.createObjectURL(new Blob([code], { type: "text/plain" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: name });
    a.click(); URL.revokeObjectURL(url);
  };
  return (
    <div className="my-3 overflow-hidden rounded-xl border border-line bg-[#0b0b0b]">
      <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-1.5">
        <span className="flex min-w-0 items-center gap-1.5 font-mono text-[11px] text-muted">
          {file ? <><FileCode2 className="size-3.5 shrink-0" /><span className="truncate">{file}</span></> : lang || "code"}
        </span>
        <span className="flex shrink-0 gap-1">
          <button onClick={copy} className="focus-ring flex items-center gap-1 rounded px-1.5 py-1 text-[11px] text-muted hover:text-fg" aria-label="Salin kode">{copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}{copied ? "Disalin" : "Copy"}</button>
          <button onClick={download} className="focus-ring flex items-center gap-1 rounded px-1.5 py-1 text-[11px] text-muted hover:text-fg" aria-label="Unduh kode"><Download className="size-3.5" />Download</button>
        </span>
      </div>
      <pre className="max-h-[480px] overflow-auto p-3 text-[12.5px] leading-relaxed"><code className="hljs font-mono" dangerouslySetInnerHTML={{ __html: html }} /></pre>
    </div>
  );
}

export const Markdown = memo(function Markdown({ content }: { content: string }) {
  const segs = useMemo(() => splitSegments(content), [content]);
  return (
    <div className="prose-chat">
      {segs.map((s, i) => s.kind === "text"
        ? <ReactMarkdown key={i} remarkPlugins={[remarkGfm]} components={{ a: ({ node, ...p }) => <a {...p} target="_blank" rel="noopener noreferrer" /> }}>{s.text}</ReactMarkdown>
        : <CodeBlock key={i} lang={s.lang} file={s.file} code={s.code} />)}
    </div>
  );
});
