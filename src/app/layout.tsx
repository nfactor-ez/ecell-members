import type { Metadata } from "next";
import { Manrope } from "next/font/google";
import "./globals.css";
import { ECellBackground } from "@/components/ecell-background";

const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope", display: "swap" });

export const metadata: Metadata = {
  title: "E-Cell MIT | Member Operations",
  description: "Publicity, attendance and contribution operations for E-Cell MIT Manipal.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={manrope.variable}>
        <ECellBackground />
        <div className="app-layer">{children}</div>
      </body>
    </html>
  );
}
