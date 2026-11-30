import type { Metadata } from "next";
import { CatalogoClient } from "@/components/retos/catalogo-client";

export const metadata: Metadata = { title: "Catálogo" };

export default function CatalogoPage() {
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-bold sm:text-4xl">Catálogo de retos</h1>
        <p className="mt-2 max-w-[70ch] text-lg text-neutral-700">
          Cada reto dura entre 30 y 60 minutos y termina en algo que funciona. Los bloqueados te dicen
          qué falta para abrirlos.
        </p>
      </header>
      <CatalogoClient />
    </div>
  );
}
