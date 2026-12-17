import type { Metadata, Viewport } from "next";
import { AppHeader } from "@/components/AppHeader";
import { TabBar } from "@/components/TabBar";
import { PwaRegister } from "@/components/PwaRegister";
import "./globals.scss";

export const metadata: Metadata = {
  title: "Anixart",
  description: "Неофициальный веб-клиент Anixart",
  applicationName: "Anixart",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Anixart",
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: "/icon-192.png",
    apple: "/icon-192.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#0f0f12",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body>
        <PwaRegister />
        <AppHeader />
        {children}
        <TabBar />
      </body>
    </html>
  );
}
