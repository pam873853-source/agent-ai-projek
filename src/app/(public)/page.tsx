import { Navbar } from "@/components/landing/Navbar";
import { Hero } from "@/components/landing/Hero";
import { AgentsSection, CtaSection, FeaturesSection, HowSection, OfficeSection } from "@/components/landing/Sections";
import { Footer } from "@/components/landing/Footer";
import { getCurrentUser } from "@/lib/auth";
import { getSetting, getSystemStatus } from "@/lib/system";

export const dynamic = "force-dynamic";

const DEFAULT_LANDING = {
  heroTitle: "Meet Your 6 AI Workers.",
  heroDescription: "Enam pekerja AI dengan kemampuan berbeda yang bekerja bersama untuk membangun, memperbaiki, mendesain, dan menguji proyek digital Anda.",
  showOffice: true,
};

async function safe<T>(p: Promise<T>, fb: T) { try { return await p; } catch { return fb; } }

export default async function LandingPage() {
  const [landing, status, user, message] = await Promise.all([
    safe(getSetting("landing", DEFAULT_LANDING), DEFAULT_LANDING),
    safe(getSystemStatus(), "OFFLINE" as const),
    safe(getCurrentUser(), null),
    safe(getSetting<string>("maintenance_message", ""), ""),
  ]);
  const l = { ...DEFAULT_LANDING, ...landing };
  return (
    <main className="overflow-x-hidden">
      <Navbar loggedIn={!!user} />
      {status !== "ONLINE" && (
        <div className="fixed inset-x-0 top-16 z-40 border-b border-[#3d3520] bg-[#16130b] px-5 py-2 text-center font-mono text-xs text-warn">
          SYSTEM {status}{message ? ` — ${message}` : ""}
        </div>
      )}
      <Hero title={l.heroTitle} description={l.heroDescription} status={status} />
      {l.showOffice && <OfficeSection />}
      <AgentsSection />
      <FeaturesSection />
      <HowSection />
      <CtaSection />
      <Footer />
    </main>
  );
}
