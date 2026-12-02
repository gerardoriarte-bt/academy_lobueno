"use client";

import Link from "next/link";
import { Check, Lock, Star } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";
import type { Mapa, NodoMapa } from "@/lib/content/mapa";
import { NIVEL_LABEL, type Nivel } from "@/lib/content/taxonomia";
import type { EstadoReto } from "@/lib/unlock/tipos";
import { cn } from "@/lib/utils";

const ESTADO_TEXTO: Record<EstadoReto, string> = {
  completado: "Completado",
  "en-curso": "En curso",
  disponible: "Disponible",
  bloqueado: "Bloqueado",
  proximamente: "Próximamente",
};

/**
 * Cómo aprovechar la academia, en 3 pasos animados: tronco común → elige tu ruta → sube de nivel.
 * Solo se animan elementos decorativos (líneas, barras, puntos): el texto está siempre visible
 * (lectores de pantalla, axe y sin JS). Con `prefers-reduced-motion` no hay animación.
 */
type NivelMapa = { nivel: Nivel; titulo: string };

export function MapaAnimado({
  mapa,
  niveles,
  troncoTerminado,
}: {
  mapa: Mapa;
  /** NIVELES_MAPA llega del servidor: lib/content/mapa importa código que no corre en el navegador. */
  niveles: NivelMapa[];
  troncoTerminado: boolean;
}) {
  const ref = useRef<HTMLElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const obs = new IntersectionObserver(
      (entradas) => {
        if (entradas.some((e) => e.isIntersecting)) {
          setVisible(true);
          obs.disconnect();
        }
      },
      { threshold: 0.2 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return (
    <section ref={ref} aria-labelledby="mapa-titulo" data-visible={visible} className="group/mapa">
      <div className="max-w-[70ch]">
        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-neutral-700">Cómo aprovechar la academia</p>
        <h2
          id="mapa-titulo"
          className="mt-2 border-t-[3px] border-neutral-950 pt-3 font-display text-4xl font-extrabold uppercase leading-[0.95] sm:text-5xl"
        >
          Tres pasos, a tu ritmo
        </h2>
        <p className="mt-3 text-lg text-neutral-700">
          Cada reto dura de 30 a 60 minutos y termina en algo que sigues usando. Tu avance es privado: aquí no hay
          rankings.
        </p>
      </div>

      <ol className="relative mt-10 grid gap-6 lg:grid-cols-3 lg:gap-0">
        {/* Línea que une los 3 pasos (decorativa, se dibuja al aparecer). */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-[22px] top-6 bottom-6 w-[3px] origin-top scale-y-0 bg-neutral-950 transition-transform duration-[1400ms] ease-out group-data-[visible=true]/mapa:scale-y-100 motion-reduce:scale-y-100 motion-reduce:transition-none lg:left-6 lg:right-6 lg:top-[22px] lg:bottom-auto lg:h-[3px] lg:w-auto lg:origin-left lg:scale-x-0 lg:scale-y-100 lg:group-data-[visible=true]/mapa:scale-x-100 lg:motion-reduce:scale-x-100"
        />

        <Paso numero={1} titulo="Haz el tronco común" retraso={0}>
          <p className="text-neutral-700">
            La base para todos: pedir bien, consultar tus documentos y armar tu primer asistente.
          </p>
          <ol className="mt-4 space-y-2">
            {mapa.tronco.map((n, i) => (
              <NodoTronco key={n.id} nodo={n} retraso={300 + i * 180} />
            ))}
          </ol>
        </Paso>

        <Paso numero={2} titulo="Elige tu ruta" retraso={450}>
          <p className="text-neutral-700">
            Al terminar el tronco se abren todas las rutas a la vez. Elige la que más te sirva; puedes hacer varias.
          </p>
          <ul className="mt-4 space-y-2">
            {mapa.carriles.map((c, i) => {
              const niveles = [...new Set(c.nodos.map((n) => n.nivel))].sort();
              return (
                <li
                  key={c.ruta.id}
                  className="relative overflow-hidden border border-neutral-300 bg-neutral-0 px-4 py-3"
                >
                  <span
                    aria-hidden="true"
                    style={{ transitionDelay: `${700 + i * 200}ms` }}
                    className="absolute inset-y-0 left-0 w-[3px] origin-top scale-y-0 bg-neutral-950 transition-transform duration-500 group-data-[visible=true]/mapa:scale-y-100 motion-reduce:scale-y-100 motion-reduce:transition-none"
                  />
                  <p className="flex flex-wrap items-center gap-2 font-semibold text-neutral-900">
                    {c.ruta.titulo}
                    {c.recomendada && (
                      <span className="inline-flex items-center gap-1 bg-neutral-900 px-2 py-0.5 text-xs font-semibold text-neutral-0">
                        <Icon as={Star} size={12} />
                        Para tu área
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-sm text-neutral-700">
                    {!troncoTerminado && <Icon as={Lock} size={14} />}
                    {c.nodos.length} {c.nodos.length === 1 ? "reto" : "retos"} · Nivel {niveles.join(" a ")}
                  </p>
                </li>
              );
            })}
          </ul>
        </Paso>

        <Paso numero={3} titulo="Sube de nivel" retraso={900}>
          <p className="text-neutral-700">Cada nivel es una forma de trabajar con la IA. Dominas uno y pasas al siguiente.</p>
          <ol className="mt-4 flex items-end gap-2" aria-label="Los tres niveles">
            {niveles.map((n, i) => (
              <li key={n.nivel} className="flex flex-1 flex-col justify-end">
                <span
                  aria-hidden="true"
                  style={{ height: `${48 + i * 40}px`, transitionDelay: `${1100 + i * 250}ms` }}
                  className="block w-full origin-bottom scale-y-0 bg-neutral-950 transition-transform duration-700 ease-out group-data-[visible=true]/mapa:scale-y-100 motion-reduce:scale-y-100 motion-reduce:transition-none"
                />
                <span className="mt-2 font-display text-2xl font-extrabold leading-none text-neutral-900">{n.nivel}</span>
                <span className="mt-1 text-sm font-semibold leading-tight text-neutral-900">{n.titulo}</span>
              </li>
            ))}
          </ol>
          <p className="mt-3 text-sm text-neutral-700">
            {niveles.map((n) => `${n.nivel} · ${NIVEL_LABEL[n.nivel]}`).join("  ·  ")}
          </p>
        </Paso>
      </ol>
    </section>
  );
}

function Paso({
  numero,
  titulo,
  retraso,
  children,
}: {
  numero: number;
  titulo: string;
  retraso: number;
  children: React.ReactNode;
}) {
  return (
    <li className="relative pl-16 lg:px-6 lg:pl-6 lg:pt-16">
      <span
        aria-hidden="true"
        style={{ transitionDelay: `${retraso}ms` }}
        className="absolute left-0 top-0 inline-flex size-12 items-center justify-center rounded-full border-[3px] border-neutral-950 bg-neutral-0 font-display text-2xl font-extrabold text-neutral-950 transition-colors duration-500 group-data-[visible=true]/mapa:bg-neutral-950 group-data-[visible=true]/mapa:text-neutral-0 motion-reduce:bg-neutral-950 motion-reduce:text-neutral-0 motion-reduce:transition-none lg:left-6"
      >
        {numero}
      </span>
      <h3 className="text-2xl font-bold">
        <span className="sr-only">Paso {numero}: </span>
        {titulo}
      </h3>
      <div className="mt-2">{children}</div>
    </li>
  );
}

function NodoTronco({ nodo, retraso }: { nodo: NodoMapa; retraso: number }) {
  const hecho = nodo.estado === "completado";
  const contenido = (
    <>
      <span
        aria-hidden="true"
        style={{ transitionDelay: `${retraso}ms` }}
        className={cn(
          "inline-flex size-8 shrink-0 items-center justify-center rounded-full border-2 border-neutral-950 text-sm font-bold transition-colors duration-500 motion-reduce:transition-none",
          hecho
            ? "group-data-[visible=true]/mapa:bg-neutral-950 group-data-[visible=true]/mapa:text-neutral-0 motion-reduce:bg-neutral-950 motion-reduce:text-neutral-0"
            : "bg-neutral-0 text-neutral-950",
        )}
      >
        {hecho ? <Icon as={Check} size={16} /> : nodo.orden}
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn("block font-semibold", nodo.enlace && "underline underline-offset-2")}>{nodo.titulo}</span>
        <span className="block text-sm text-neutral-700">
          {ESTADO_TEXTO[nodo.estado]}
          {nodo.opcional && " · Opcional"}
        </span>
      </span>
      {nodo.actual && (
        <span className="inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-accent-700">
          <span aria-hidden="true" className="relative inline-flex size-2.5">
            <span className="absolute inline-flex size-full rounded-full bg-accent-500 opacity-60 motion-safe:animate-ping" />
            <span className="relative inline-flex size-2.5 rounded-full bg-accent-600" />
          </span>
          Aquí vas
        </span>
      )}
    </>
  );
  const clases = cn(
    "flex items-center gap-3 border bg-neutral-0 px-3 py-2",
    nodo.actual ? "border-accent-600 border-2" : "border-neutral-300",
  );
  return (
    <li aria-current={nodo.actual ? "step" : undefined}>
      {nodo.enlace ? (
        <Link href={`/reto/${nodo.slug}`} className={cn(clases, "min-h-11 hover:bg-neutral-100")}>
          {contenido}
          <span className="sr-only"> (reto {nodo.orden} del tronco común)</span>
        </Link>
      ) : (
        <div className={clases}>{contenido}</div>
      )}
    </li>
  );
}
