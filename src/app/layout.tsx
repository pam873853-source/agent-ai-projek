import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { ToastProvider } from "@/components/ui/toast";
import { ConfirmProvider } from "@/components/ui/confirm";
import { ZoomLock } from "@/components/ui/ZoomLock";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { themeInitScript } from "@/components/theme/script";
import { SITE, baseUrl } from "@/config/site";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono", display: "swap" });

export const metadata: Metadata = {
  title: { default: "AGENT AI — 6 PEKERJA", template: "%s · AGENT AI" },
  description: "Enam pekerja AI dengan kemampuan berbeda yang bekerja bersama untuk membangun, memperbaiki, mendesain, dan menguji proyek digital Anda.",
  metadataBase: new URL(baseUrl()),
  openGraph: { title: SITE.name, url: SITE.url, siteName: SITE.name, type: "website" },
  icons: { icon: "/icons/logo.svg" },
};

export const viewport: Viewport = { themeColor: [{ media: "(prefers-color-scheme: light)", color: "#f6f6f6" }, { media: "(prefers-color-scheme: dark)", color: "#080808" }], width: "device-width", initialScale: 1, maximumScale: 1, minimumScale: 1, userScalable: false, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" data-theme="dark" className={`${inter.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-dvh bg-bg text-fg">
        <ZoomLock />
        <ThemeProvider>
          <ToastProvider><ConfirmProvider>{children}</ConfirmProvider></ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
