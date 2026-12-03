import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "JJS Operations | Cleaning & Facility Management",
  description: "Cleaning operations workspace for Jaringan Jaya Solution (M) Sdn. Bhd.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/brand/logo.webp", apple: "/brand/app-192.png" },
  appleWebApp: { capable: true, statusBarStyle: "default", title: "JJS Operations" },
};
export const viewport: Viewport = { themeColor: "#171c26" };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
