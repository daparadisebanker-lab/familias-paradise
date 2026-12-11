import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import type { ReactNode } from "react";

import { ServiceWorker } from "./service-worker";
import { fontVariables, typefaceAttributes } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Familias Paradise", template: "%s · Familias Paradise" },
  description: "El Momento de la semana de su hijo o hija.",
  applicationName: "Familias Paradise",
  // Private app: never indexed (also X-Robots-Tag and robots.txt).
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: { index: false, follow: false },
  },
  referrer: "no-referrer",
  icons: { icon: "/icon.svg", apple: { url: "/apple-touch-icon.png", sizes: "180x180" } },
  formatDetection: { telephone: false, email: false, address: false },
};

export const viewport: Viewport = {
  themeColor: "#F1ECE0",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Reading the nonce makes every page dynamic, which this private app is anyway.
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="es-PE" className={fontVariables} {...typefaceAttributes}>
      <body className="min-h-dvh bg-ground font-ui text-16 text-night antialiased">
        {children}
        <ServiceWorker nonce={nonce} />
      </body>
    </html>
  );
}
