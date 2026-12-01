"use client";

import { Lock, Search, SearchX, SlidersHorizontal, X } from "lucide-react";
import { RUTAS_PREVIEW } from "@/lib/content/rutas-preview";
import { useId, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import {
  AREAS,
  AREA_LABEL,
  CATEGORIAS,
  CATEGORIA_LABEL,
  NIVELES,
  NIVEL_LABEL,
  RECORRIDOS,
  RECORRIDO_LABEL,
  aplicaAArea,
  type Area,
  type Categoria,
  type Nivel,
  type Recorrido,
} from "@/lib/content/taxonomia";
import type { RetoMeta } from "@/lib/content/tipos";
import type { EstadoReto } from "@/lib/unlock/tipos";
import { cn } from "@/lib/utils";
import { RetoCard } from "./reto-card";

export type ItemCatalogo = { reto: RetoMeta; estado: EstadoReto; retoPrevio?: RetoMeta };

const DESCRIPCION_RECORRIDO: Record<Recorrido, string> = {
  "tronco-comun": "La base para todos. Se hacen en orden: cada reto se abre al entregar el anterior.",
  area: "Retos pensados para tareas de un área. Se abren al terminar el tronco común.",
};

const ABIERTOS: EstadoReto[] = ["disponible", "en-curso", "completado"];

/** Select nativo compacto: accesible por teclado y cómodo en el celular. */
function Filtro({
  etiqueta,
  valor,
  onCambiar,
  children,
}: {
  etiqueta: string;
  valor: string;
  onCambiar: (v: string) => void;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className="text-xs font-semibold uppercase tracking-wide text-neutral-700">
        {etiqueta}
      </label>
      <select
        id={id}
        value={valor}
        onChange={(e) => onCambiar(e.target.value)}
        className={cn(
          "min-h-11 w-full rounded-input border bg-neutral-0 px-3 text-base text-neutral-900",
          valor ? "border-neutral-900 font-medium" : "border-neutral-300",
        )}
      >
        {children}
      </select>
    </div>
  );
}

/** Los retos y su estado llegan del servidor (content/retos/*.mdx); aquí solo se filtra y se agrupa. */
export function CatalogoClient({ items }: { items: ItemCatalogo[] }) {
  const [texto, setTexto] = useState("");
  const [categoria, setCategoria] = useState<Categoria | "">("");
  const [nivel, setNivel] = useState<Nivel | "">("");
  const [area, setArea] = useState<Area | "">("");
  const [soloAbiertos, setSoloAbiertos] = useState(false);
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(false);
  const idBuscar = useId();
  const idPanel = useId();

  const consulta = texto.trim().toLowerCase();
  const visibles = items.filter(
    ({ reto: r, estado }) =>
      (!categoria || r.categoria === categoria) &&
      (!nivel || r.nivel === nivel) &&
      (!area || aplicaAArea(r.areas, area)) &&
      (!soloAbiertos || ABIERTOS.includes(estado)) &&
      (!consulta || `${r.titulo} ${r.resumen} ${r.herramientas.join(" ")}`.toLowerCase().includes(consulta)),
  );
  const hayFiltros = categoria !== "" || nivel !== "" || area !== "" || soloAbiertos || consulta !== "";
  const nFiltros = [categoria, nivel, area].filter((v) => v !== "").length;
  function limpiar() {
    setTexto("");
    setCategoria("");
    setNivel("");
    setArea("");
    setSoloAbiertos(false);
  }

  const grupos = RECORRIDOS.map((rec) => ({
    recorrido: rec,
    items: visibles.filter((i) => i.reto.recorrido === rec).sort((a, b) => a.reto.orden - b.reto.orden),
  })).filter((g) => g.items.length > 0);

  return (
    <div className="space-y-8">
      <section aria-label="Filtros" className="rounded-card border border-neutral-200 bg-neutral-0 p-4 sm:p-5">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))]">
          <div className="flex min-w-0 flex-col gap-1 sm:col-span-2 lg:col-span-1">
            <label htmlFor={idBuscar} className="text-xs font-semibold uppercase tracking-wide text-neutral-700">
              Buscar
            </label>
            <div className="relative">
              <Icon
                as={Search}
                size={18}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500"
              />
              <input
                id={idBuscar}
                type="search"
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                placeholder="Un tema o una herramienta: Gemini, correo…"
                className="min-h-11 w-full rounded-input border border-neutral-300 bg-neutral-0 pl-10 pr-3 text-base text-neutral-900 placeholder:text-neutral-500"
              />
            </div>
          </div>
          <button
            type="button"
            aria-expanded={filtrosAbiertos}
            aria-controls={idPanel}
            onClick={() => setFiltrosAbiertos((v) => !v)}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-input border border-neutral-300 bg-neutral-0 px-4 font-medium text-neutral-900 hover:bg-neutral-100 sm:hidden"
          >
            <Icon as={SlidersHorizontal} size={18} />
            {filtrosAbiertos ? "Ocultar filtros" : "Filtrar por categoría, nivel o área"}
            {nFiltros > 0 && <span className="tabular">({nFiltros})</span>}
          </button>
          <div
            id={idPanel}
            className={cn(
              filtrosAbiertos ? "grid" : "hidden",
              "gap-3 sm:col-span-1 sm:contents",
            )}
          >
          <Filtro etiqueta="Categoría" valor={categoria} onCambiar={(v) => setCategoria(v as Categoria | "")}>
            <option value="">Todas</option>
            {CATEGORIAS.map((c) => (
              <option key={c} value={c}>
                {CATEGORIA_LABEL[c]}
              </option>
            ))}
          </Filtro>
          <Filtro
            etiqueta="Nivel"
            valor={nivel === "" ? "" : String(nivel)}
            onCambiar={(v) => setNivel(v === "" ? "" : (Number(v) as Nivel))}
          >
            <option value="">Todos</option>
            {NIVELES.map((n) => (
              <option key={n} value={n}>
                {n} · {NIVEL_LABEL[n]}
              </option>
            ))}
          </Filtro>
          <Filtro etiqueta="Área" valor={area} onCambiar={(v) => setArea(v as Area | "")}>
            <option value="">Todas</option>
            {AREAS.map((a) => (
              <option key={a} value={a}>
                {AREA_LABEL[a]}
              </option>
            ))}
          </Filtro>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-neutral-900">
            <input
              type="checkbox"
              checked={soloAbiertos}
              onChange={(e) => setSoloAbiertos(e.target.checked)}
              className="size-5 shrink-0 accent-neutral-900"
            />
            Solo los que puedo hacer ahora
          </label>
          <div className="flex items-center gap-3">
            <p role="status" className="tabular text-sm text-neutral-700">
              Mostrando {visibles.length} de {items.length} retos
            </p>
            {hayFiltros && (
              <Button variant="ghost" onClick={limpiar} className="min-h-11 px-3 text-sm">
                <Icon as={X} size={16} />
                Quitar filtros
              </Button>
            )}
          </div>
        </div>
      </section>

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
        grupos.map((g) => {
          const abiertos = g.items.filter((i) => ABIERTOS.includes(i.estado)).length;
          return (
            <section key={g.recorrido} aria-labelledby={`grupo-${g.recorrido}`}>
              <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
                <div>
                  <h2 id={`grupo-${g.recorrido}`} className="text-2xl font-bold">
                    {RECORRIDO_LABEL[g.recorrido]}
                  </h2>
                  <p className="mt-1 max-w-[70ch] text-neutral-700">{DESCRIPCION_RECORRIDO[g.recorrido]}</p>
                </div>
                <p className="tabular text-sm text-neutral-700">
                  {g.items.length} {g.items.length === 1 ? "reto" : "retos"} · {abiertos}{" "}
                  {abiertos === 1 ? "abierto" : "abiertos"}
                </p>
              </div>
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {g.items.map(({ reto, estado, retoPrevio }) => (
                  <li key={reto.id}>
                    <RetoCard reto={reto} estado={estado} retoPrevio={retoPrevio} />
                  </li>
                ))}
              </ul>
            </section>
          );
        })
      )}

      {!hayFiltros && (
        <section aria-labelledby="grupo-rutas">
          <div className="mb-4">
            <h2 id="grupo-rutas" className="text-2xl font-bold">
              Rutas
            </h2>
            <p className="mt-1 max-w-[70ch] text-neutral-700">
              Se abren todas juntas al terminar el tronco común. Elige la que más te sirva; puedes hacer varias.
            </p>
          </div>
          {/* TODO(S2b): las rutas y sus retos salen de content/rutas.yml y content/retos (D12). */}
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {RUTAS_PREVIEW.map((ruta) => (
              <li key={ruta.id}>
                <article className="flex h-full flex-col gap-3 rounded-card border border-dashed border-neutral-300 bg-neutral-50 p-5">
                  <div className="flex items-center justify-between gap-3">
                    <p className="tabular text-sm font-medium text-neutral-700">
                      {ruta.retos} retos · {ruta.niveles}
                    </p>
                    <span className="inline-flex items-center gap-2 text-sm font-semibold text-neutral-700">
                      <Icon as={Lock} />
                      Bloqueada
                    </span>
                  </div>
                  <h3 className="text-lg font-bold sm:text-xl">{ruta.titulo}</h3>
                  <p className="text-neutral-700">{ruta.promesa}</p>
                  <p className="mt-auto border-t border-neutral-200 pt-3 text-sm font-medium text-neutral-900">
                    Se abre al terminar el tronco común.
                  </p>
                </article>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
