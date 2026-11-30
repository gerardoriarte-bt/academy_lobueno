"use client";

import { SearchX } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import {
  AREAS,
  AREA_LABEL,
  CATEGORIAS,
  CATEGORIA_LABEL,
  NIVELES,
  NIVEL_LABEL,
  aplicaAArea,
  type Area,
  type Categoria,
  type Nivel,
} from "@/lib/content/taxonomia";
import type { RetoMeta } from "@/lib/content/tipos";
import type { EstadoReto } from "@/lib/fixtures/tipos";
import { RetoCard } from "./reto-card";

function Grupo<T extends string | number>({
  titulo,
  valores,
  etiqueta,
  activo,
  onElegir,
}: {
  titulo: string;
  valores: readonly T[];
  etiqueta: (v: T) => string;
  activo: T | null;
  onElegir: (v: T | null) => void;
}) {
  const id = `filtro-${titulo.toLowerCase()}`;
  return (
    <div role="group" aria-labelledby={id}>
      <p id={id} className="mb-2 text-sm font-semibold text-neutral-900">
        {titulo}
      </p>
      <div className="flex flex-wrap gap-2">
        {valores.map((v) => (
          <Chip key={v} activo={activo === v} onClick={() => onElegir(activo === v ? null : v)}>
            {etiqueta(v)}
          </Chip>
        ))}
      </div>
    </div>
  );
}

export type ItemCatalogo = { reto: RetoMeta; estado: EstadoReto; retoPrevio?: RetoMeta };

/** Los retos y su estado llegan del servidor (content/retos/*.mdx); aquí solo se filtra. */
export function CatalogoClient({ items }: { items: ItemCatalogo[] }) {
  const [categoria, setCategoria] = useState<Categoria | null>(null);
  const [nivel, setNivel] = useState<Nivel | null>(null);
  const [area, setArea] = useState<Area | null>(null);

  const visibles = items.filter(
    ({ reto: r }) =>
      (!categoria || r.categoria === categoria) &&
      (!nivel || r.nivel === nivel) &&
      (!area || aplicaAArea(r.areas, area)),
  );
  const hayFiltros = categoria !== null || nivel !== null || area !== null;
  function limpiar() {
    setCategoria(null);
    setNivel(null);
    setArea(null);
  }

  return (
    <div className="space-y-6">
      <section aria-label="Filtros" className="space-y-4 rounded-card border border-neutral-200 bg-neutral-0 p-5">
        <Grupo titulo="Categoría" valores={CATEGORIAS} etiqueta={(v) => CATEGORIA_LABEL[v]} activo={categoria} onElegir={setCategoria} />
        <Grupo titulo="Nivel" valores={NIVELES} etiqueta={(v) => `${v} · ${NIVEL_LABEL[v]}`} activo={nivel} onElegir={setNivel} />
        <Grupo titulo="Área" valores={AREAS} etiqueta={(v) => AREA_LABEL[v]} activo={area} onElegir={setArea} />
        {hayFiltros && (
          <Button variant="ghost" onClick={limpiar}>
            Quitar filtros
          </Button>
        )}
      </section>

      <p role="status" className="tabular text-sm text-neutral-700">
        Mostrando {visibles.length} de {items.length} retos
      </p>

      {visibles.length === 0 ? (
        <EmptyState
          icono={SearchX}
          titulo="Ningún reto coincide con estos filtros"
          descripcion="Todavía no hay retos con esa combinación. Quita un filtro para ver más."
          accion={
            <Button variant="secondary" onClick={limpiar}>
              Quitar filtros
            </Button>
          }
        />
      ) : (
        <>
        <h2 className="sr-only">Retos</h2>
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visibles.map(({ reto, estado, retoPrevio }) => (
            <li key={reto.id}>
              <RetoCard reto={reto} estado={estado} retoPrevio={retoPrevio} />
            </li>
          ))}
        </ul>
        </>
      )}
    </div>
  );
}
