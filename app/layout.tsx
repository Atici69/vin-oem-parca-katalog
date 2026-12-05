import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Parça Atlası | VIN ve OEM Parça Arama",
  description: "VIN çözümleme ve OEM yedek parça katalog arama platformu.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="tr"><body>{children}</body></html>;
}
