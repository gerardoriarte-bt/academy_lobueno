import type { Metadata } from "next";
import { CatalogoClient } from "@/components/retos/catalogo-client";
import { getRetos } from "@/lib/content/retos";
import { aMeta } from "@/lib/content/tipos";
import { estadoDeReto, retoQueFalta } from "@/lib/fixtures/participante";

export const metadata: Metadata = { title: "Catálogo" };

export default function CatalogoPage() {
  const retos = getRetos().map(aMeta);
  const items = retos.map((reto) => ({
    reto,
    estado: estadoDeReto(reto, retos),
    retoPrevio: retoQueFalta(reto, retos),
  }));
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-bold sm:text-4xl">Catálogo de retos</h1>
        <p className="mt-2 max-w-[70ch] text-lg text-neutral-700">
          Cada reto dura entre 30 y 60 minutos y termina en algo que funciona. Los bloqueados te dicen
          qué falta para abrirlos.
        </p>
      </header>
      <CatalogoClient items={items} />
    </div>
  );
}
