"use client";

import { Search, SearchX, SlidersHorizontal, Star, X } from "lucide-react";
import { useId, useMemo, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { coincide, palabrasDe, textoBuscable } from "@/lib/content/busqueda";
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
import { esRecomendada, textoNiveles, type RutaConConteo } from "@/lib/content/rutas";
import type { RetoMeta } from "@/lib/content/tipos";
import type { EstadoReto } from "@/lib/unlock/tipos";
import { cn } from "@/lib/utils";
import { RetoCard } from "./reto-card";

export type ItemCatalogo = { reto: RetoMeta; estado: EstadoReto; retoPrevio?: RetoMeta };

const DESCRIPCION_TRONCO = "La base para todos. Se hacen en orden: cada reto se abre al entregar el anterior.";
const TRONCO = "tronco-comun";

const ABIERTOS: EstadoReto[] = ["disponible", "en-curso", "completado"];

/** Clave de agrupación: el tronco común o el id de la ruta. */
const grupoDe = (r: RetoMeta) => (r.recorrido === "tronco-comun" ? TRONCO : (r.ruta ?? ""));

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

/** Opción del menú de rutas: botón con aria-pressed y conteo de lo que se vería al elegirla. */
function OpcionRuta({
  activa,
  onElegir,
  conteo,
  recomendada = false,
  children,
}: {
  activa: boolean;
  onElegir: () => void;
  conteo: number;
  recomendada?: boolean;
  children: ReactNode;
}) {
  return (
    <li>
      <button
        type="button"
        aria-pressed={activa}
        onClick={onElegir}
        className={cn(
          "flex min-h-11 w-full items-center justify-between gap-2 rounded-input px-3 py-2 text-left text-sm transition-colors duration-150 ease-out",
          activa ? "bg-neutral-950 font-semibold text-neutral-0" : "text-neutral-900 hover:bg-neutral-100",
        )}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          {recomendada && <Icon as={Star} size={14} className="shrink-0" />}
          <span className="min-w-0">{children}</span>
          {recomendada && <span className="sr-only"> (recomendada para tu área)</span>}
        </span>
        <span className={cn("tabular shrink-0 text-xs", activa ? "text-neutral-300" : "text-neutral-600")}>
          {conteo}
        </span>
      </button>
    </li>
  );
}

/** Los retos y su estado llegan del servidor (content/retos/*.mdx); aquí solo se filtra y se agrupa. */
export function CatalogoClient({
  items,
  rutas,
  areaPersona,
  esSuperadmin = false,
}: {
  items: ItemCatalogo[];
  /** Rutas de content/rutas.yml con sus conteos reales (D12). */
  rutas: RutaConConteo[];
  /** Área de la persona (nivelación): solo destaca rutas recomendadas, no filtra (D12). */
  areaPersona: Area | null;
  /** D7: el superadmin puede revisar cualquier reto aunque para un participante esté cerrado. */
  esSuperadmin?: boolean;
}) {
  const [texto, setTexto] = useState("");
  const [grupo, setGrupo] = useState<string>("");
  const [categoria, setCategoria] = useState<Categoria | "">("");
  const [nivel, setNivel] = useState<Nivel | "">("");
  const [area, setArea] = useState<Area | "">("");
  const [soloAbiertos, setSoloAbiertos] = useState(false);
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(false);
  const idBuscar = useId();
  const idPanel = useId();
  const resultadosRef = useRef<HTMLDivElement>(null);

  // El texto buscable de cada reto se arma una sola vez (sin tildes, con ruta y categorías).
  const buscables = useMemo(
    () => new Map(items.map(({ reto }) => [reto.id, textoBuscable(reto, rutas)])),
    [items, rutas],
  );

  const palabras = palabrasDe(texto);
  /** Todos los filtros menos el de ruta: sirve para contar cuántos retos verías en cada ruta. */
  const pasaOtros = ({ reto: r, estado }: ItemCatalogo) =>
    (!categoria || r.categorias.includes(categoria)) &&
    (!nivel || r.nivel === nivel) &&
    (!area || aplicaAArea(r.areas, area)) &&
    (!soloAbiertos || ABIERTOS.includes(estado)) &&
    (palabras.length === 0 || coincide(buscables.get(r.id) ?? "", palabras));
  const candidatos = items.filter(pasaOtros);
  const visibles = candidatos.filter((i) => !grupo || grupoDe(i.reto) === grupo);
  const conteoDe = (clave: string) => candidatos.filter((i) => grupoDe(i.reto) === clave).length;

  const hayFiltros =
    grupo !== "" || categoria !== "" || nivel !== "" || area !== "" || soloAbiertos || palabras.length > 0;
  const nFiltros = [grupo, categoria, nivel, area].filter((v) => v !== "").length + (soloAbiertos ? 1 : 0);
  function limpiar() {
    setTexto("");
    setGrupo("");
    setCategoria("");
    setNivel("");
    setArea("");
    setSoloAbiertos(false);
  }
  function elegirGrupo(clave: string) {
    setGrupo(clave);
    // En pantallas chicas los resultados quedan debajo del menú: se lleva la vista a ellos.
    if (typeof window !== "undefined" && window.matchMedia("(max-width: 1023px)").matches) {
      setFiltrosAbiertos(false);
      resultadosRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  // Rutas recomendadas para el área de la persona primero (D12: destaca, no limita).
  const rutasOrdenadas = [...rutas].sort(
    (a, b) => Number(esRecomendada(b, areaPersona)) - Number(esRecomendada(a, areaPersona)),
  );

  const porOrden = (a: ItemCatalogo, b: ItemCatalogo) => a.reto.orden - b.reto.orden;
  const grupos: {
    clave: string;
    titulo: string;
    descripcion: string;
    paraQuien?: string;
    recomendada: boolean;
    resumen?: string;
    items: ItemCatalogo[];
  }[] = [
    {
      clave: TRONCO,
      titulo: "Tronco común",
      descripcion: DESCRIPCION_TRONCO,
      recomendada: false,
      items: visibles.filter((i) => i.reto.recorrido === "tronco-comun").sort(porOrden),
    },
    ...rutasOrdenadas.map((ruta) => ({
      clave: ruta.id,
      titulo: ruta.titulo,
      descripcion: ruta.descripcion,
      paraQuien: ruta.paraQuien,
      recomendada: esRecomendada(ruta, areaPersona),
      resumen: `${textoNiveles(ruta)} · `,
      items: visibles.filter((i) => i.reto.ruta === ruta.id).sort(porOrden),
    })),
  ].filter((g) => g.items.length > 0);

  return (
    <div className="grid gap-6 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-8">
      <aside
        aria-label="Filtros"
        className="rounded-card border border-neutral-200 bg-neutral-0 p-4 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:self-start lg:overflow-y-auto"
      >
        <div className="flex min-w-0 flex-col gap-1">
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
              placeholder="Tema, rol o herramienta"
              className="min-h-11 w-full rounded-input border border-neutral-300 bg-neutral-0 pl-10 pr-3 text-base text-neutral-900 placeholder:text-neutral-500"
            />
          </div>
          <p className="text-xs text-neutral-600">Por ejemplo: contratos, video, Gemini correo.</p>
        </div>

        <button
          type="button"
          aria-expanded={filtrosAbiertos}
          aria-controls={idPanel}
          onClick={() => setFiltrosAbiertos((v) => !v)}
          className="mt-3 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-input border border-neutral-300 bg-neutral-0 px-4 font-medium text-neutral-900 hover:bg-neutral-100 lg:hidden"
        >
          <Icon as={SlidersHorizontal} size={18} />
          {filtrosAbiertos ? "Ocultar filtros" : "Filtrar por ruta, categoría o área"}
          {nFiltros > 0 && <span className="tabular">({nFiltros})</span>}
        </button>

        <div id={idPanel} className={cn(filtrosAbiertos ? "block" : "hidden", "lg:block")}>
          <nav aria-label="Rutas" className="mt-5">
            <h2 className="mb-1 px-1 text-xs font-semibold uppercase tracking-wide text-neutral-700">Ruta</h2>
            <ul className="space-y-0.5">
              <OpcionRuta activa={grupo === ""} onElegir={() => elegirGrupo("")} conteo={candidatos.length}>
                Todas
              </OpcionRuta>
              <OpcionRuta activa={grupo === TRONCO} onElegir={() => elegirGrupo(TRONCO)} conteo={conteoDe(TRONCO)}>
                Tronco común
              </OpcionRuta>
              {rutasOrdenadas.map((ruta) => (
                <OpcionRuta
                  key={ruta.id}
                  activa={grupo === ruta.id}
                  onElegir={() => elegirGrupo(ruta.id)}
                  conteo={conteoDe(ruta.id)}
                  recomendada={esRecomendada(ruta, areaPersona)}
                >
                  {ruta.titulo}
                </OpcionRuta>
              ))}
            </ul>
          </nav>

          <div className="mt-5 space-y-3 border-t border-neutral-200 pt-4">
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
            <Filtro etiqueta="Categoría" valor={categoria} onCambiar={(v) => setCategoria(v as Categoria | "")}>
              <option value="">Todas</option>
              {CATEGORIAS.map((c) => (
                <option key={c} value={c}>
                  {CATEGORIA_LABEL[c]}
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
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium text-neutral-900">
              <input
                type="checkbox"
                checked={soloAbiertos}
                onChange={(e) => setSoloAbiertos(e.target.checked)}
                className="size-5 shrink-0 accent-neutral-900"
              />
              Solo los que puedo hacer ahora
            </label>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-neutral-200 pt-3">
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
      </aside>

      <div ref={resultadosRef} className="min-w-0 scroll-mt-4 space-y-10">
        {visibles.length === 0 ? (
          <EmptyState
            icono={SearchX}
            titulo="Ningún reto coincide con estos filtros"
            descripcion="Prueba con otra palabra o quita un filtro para ver más."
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
              <section key={g.clave} aria-labelledby={`grupo-${g.clave}`}>
                <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
                  <div>
                    <h2
                      id={`grupo-${g.clave}`}
                      className="flex flex-wrap items-center gap-x-3 gap-y-1 text-2xl font-bold"
                    >
                      {g.titulo}
                      {g.recomendada && (
                        <span className="inline-flex items-center gap-1.5 rounded-pill bg-neutral-950 px-3 py-1 text-sm font-semibold text-neutral-0">
                          <Icon as={Star} size={14} />
                          Recomendada para tu área
                        </span>
                      )}
                    </h2>
                    <p className="mt-1 max-w-[70ch] text-neutral-700">{g.descripcion}</p>
                    {g.paraQuien && (
                      <p className="mt-1 max-w-[70ch] text-sm text-neutral-700">Para: {g.paraQuien}</p>
                    )}
                    {g.clave !== TRONCO && (
                      <p className="mt-1 text-sm text-neutral-700">
                        Se abre al terminar el tronco común; después, en orden.
                      </p>
                    )}
                  </div>
                  <p className="tabular text-sm text-neutral-700">
                    {g.resumen}
                    {g.items.length} {g.items.length === 1 ? "reto" : "retos"} · {abiertos}{" "}
                    {abiertos === 1 ? "abierto" : "abiertos"}
                  </p>
                </div>
                <ul className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-3">
                  {g.items.map(({ reto, estado, retoPrevio }) => (
                    <li key={reto.id}>
                      <RetoCard reto={reto} estado={estado} retoPrevio={retoPrevio} vistaPrevia={esSuperadmin} />
                    </li>
                  ))}
                </ul>
              </section>
            );
          })
        )}
      </div>
    </div>
  );
}
