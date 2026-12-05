import { Navbar } from "@/components/landing/Navbar";
import { Footer } from "@/components/landing/Footer";

export function StaticPage({ title, eyebrow, children }: { title: string; eyebrow: string; children: React.ReactNode }) {
  return (
    <main>
      <Navbar />
      <article className="mx-auto max-w-3xl px-5 pb-24 pt-32">
        <p className="font-mono text-[11px] tracking-[0.25em] text-muted">{eyebrow}</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight">{title}</h1>
        <div className="prose-chat mt-8 space-y-4 text-muted [&_h2]:text-fg">{children}</div>
      </article>
      <Footer />
    </main>
  );
}
