import { Suspense } from "react";
import { BandaDemo } from "@/components/demo/banda-demo";
import type { Metadata } from "next";
import { Barlow_Condensed, Inter, Libre_Caslon_Text } from "next/font/google";
import "./globals.css";
import { NOMBRE_PLATAFORMA } from "@/lib/marca";

// Lo Bueno: Review Condensed (display), Messina Sans (texto) y RT Rondelle (editorial) son
// comerciales; mientras no estén las licencias se usan sus fallbacks web del sistema de diseño.
const barlowCondensed = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-barlow-condensed",
  display: "swap",
});

const libreCaslon = Libre_Caslon_Text({
  subsets: ["latin"],
  weight: ["400"],
  style: ["normal", "italic"],
  variable: "--font-libre-caslon",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: NOMBRE_PLATAFORMA, template: `%s · ${NOMBRE_PLATAFORMA}` },
  description: "Aprende a usar IA en tu trabajo con retos de 30 a 60 minutos, paso a paso.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${barlowCondensed.variable} ${libreCaslon.variable} ${inter.variable}`}>
      <body>
        <Suspense fallback={null}>
          <BandaDemo />
        </Suspense>
        {children}
      </body>
    </html>
  );
}
