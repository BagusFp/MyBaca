import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import ServiceWorkerRegister from "@/components/ServiceWorkerRegister";
import Shell from "@/components/Shell";
import "./globals.css";

export const metadata: Metadata = {
  title: "MyBaca",
  description: "Reader manhwa dan manhua pribadi tanpa iklan.",
  applicationName: "MyBaca",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "MyBaca",
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/pwa-icon/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/pwa-icon/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/pwa-icon/icon-180.png", sizes: "180x180", type: "image/png" },
    ],
  },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#101010",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="id">
      <body>
        <ServiceWorkerRegister />
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
