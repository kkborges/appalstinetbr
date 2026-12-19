import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SessionProvider } from "@/components/providers/session-provider";
import { Toaster } from "@/components/ui/toaster";
import { PwaProvider } from "@/components/pwa/pwa-provider";

export const metadata: Metadata = {
  metadataBase: new URL((process.env.NEXTAUTH_URL || "http://localhost:3000").replace(/\/$/, "")),
  title: "SOServices Marketplace - Encontre fornecedores e serviços próximos",
  openGraph: { type: "website", locale: "pt_BR", siteName: "SOServices Marketplace", images: [{ url: "/brand/og-image.png", width: 1200, height: 630 }] },
  description: "Marketplace baseado em geolocalização que conecta você a fornecedores e prestadores de serviços na sua região.",
  keywords: ["marketplace", "localização", "fornecedores", "serviços", "geolocalização"],
  appleWebApp: { capable: true, title: "Marketplace", statusBarStyle: "default" },
  icons: { icon: [{ url: "/brand/favicon.ico" }, { url: "/brand/favicon-32.png", sizes: "32x32", type: "image/png" }], apple: "/brand/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#222E42",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <body className="font-sans antialiased">
        <SessionProvider>
          {children}
          <Toaster />
          <PwaProvider />
        </SessionProvider>
      </body>
    </html>
  );
}
