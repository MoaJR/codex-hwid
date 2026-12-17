import type { Metadata } from "next";
import { DM_Sans, Gantari } from "next/font/google";
import { DevAutoReload } from "@/components/dev/dev-auto-reload";
import "@/styles/tokens.css";
import "./globals.css";

const dmSans = DM_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-dm-sans",
});

const gantari = Gantari({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  display: "swap",
  variable: "--font-gantari",
});

export const metadata: Metadata = {
  title: {
    default: "Dr. Douglas Vaz — Psiquiatria, Saúde Mental e Qualidade de Vida",
    template: "%s | Dr. Douglas Vaz",
  },
  description:
    "Acompanhamento psiquiátrico pautado em escuta qualificada, clareza diagnóstica e cuidado baseado em evidências científicas.",
  icons: {
    icon: "/brand/icone-logo.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR" className={`${dmSans.variable} ${gantari.variable}`}>
      <body>
        {children}
        {process.env.NODE_ENV === "development" ? <DevAutoReload /> : null}
      </body>
    </html>
  );
}
