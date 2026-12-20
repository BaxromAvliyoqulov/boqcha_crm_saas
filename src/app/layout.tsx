import type { Metadata, Viewport } from "next";
import { OfflineBanner } from "@/components/offline-banner";
import { PwaRegister } from "@/components/pwa-register";
import { ToastProvider } from "@/components/toast";
import "./globals.css";

export const metadata: Metadata = {
  title: "Bog'cha CRM",
  description: "Bog'cha davomati va hisob-kitobi",
  appleWebApp: {
    capable: true,
    title: "Bog'cha CRM",
    statusBarStyle: "default",
  },
  icons: {
    apple: "/icons/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#4f46e5",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="uz">
      <body>
        <ToastProvider>
          <OfflineBanner />
          <PwaRegister />
          {children}
        </ToastProvider>
      </body>
    </html>
  );
}
