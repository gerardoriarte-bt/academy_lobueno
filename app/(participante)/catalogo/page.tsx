import type { Metadata } from "next";
import { CatalogoClient } from "@/components/retos/catalogo-client";
import { requireNivelado } from "@/lib/auth/dal";
import { areaDe } from "@/lib/nivelacion/toma";
import { getRutas } from "@/lib/content/retos";
import { rutasConConteo } from "@/lib/content/rutas";
import { retosVigentesMeta } from "@/lib/verificacion";
import { estadosDe } from "@/lib/unlock";

export const metadata: Metadata = { title: "Catálogo" };

export default async function CatalogoPage() {
  // I18: sin la toma 1 de la nivelación no hay catálogo (servidor + base).
  const usuario = await requireNivelado();
  // D12: el área recomienda, no limita: todos ven todos los retos. D7: el superadmin ve todo.
  // I28: los retos vigentes de este pedido (MDX + lo verificado en la plataforma).
  const retos = await retosVigentesMeta();
  const area = await areaDe(usuario.id);
  // El estado de cada tarjeta sale de lib/unlock (servidor + base): aquí solo se refleja (I4).
  const { estados } = await estadosDe(usuario.id, retos);
  const items = retos.map((reto) => {
    const info = estados.get(reto.id)!;
    return { reto, estado: info.estado, retoPrevio: retos.find((r) => r.id === info.previo?.id) };
  });
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-bold sm:text-4xl">Catálogo de retos</h1>
        <p className="mt-2 max-w-[70ch] text-lg text-neutral-700">
          Cada reto dura entre 30 y 90 minutos y termina en algo que funciona. Los bloqueados te dicen
          qué falta para abrirlos.
        </p>
      </header>
      <CatalogoClient items={items} rutas={rutasConConteo(getRutas(), retos)} areaPersona={area} esSuperadmin={usuario.rol === "superadmin"} />
    </div>
  );
}
