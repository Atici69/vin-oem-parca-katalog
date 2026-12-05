import type { Metadata } from "next";
import "./globals.css";
import "./fiyat.css";

export const metadata: Metadata = {
  title: "Parça Atlası | Şasi, OEM ve Muadil Parça Araştırma",
  description: "Şasi numarası çözümleme, OEM parça arama, muadil katalog ve araç uyumluluğu araştırma platformu.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="tr"><body>{children}</body></html>;
}
