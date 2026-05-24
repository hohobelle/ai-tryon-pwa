import type { Metadata } from "next";
import { PWARegister } from "@/lib/pwa";
import "./globals.css";
export const metadata: Metadata = {
  title: "TryOn Lab",
  description: "???????????? AI ????",
  applicationName: "TryOn Lab",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon-192.png", apple: "/icon-192.png" },
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (<html lang="zh-CN"><body><PWARegister />{children}</body></html>);
}
