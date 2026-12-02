import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Star } from "lucide-react";
import { NodoReto } from "@/components/mapa/nodo-reto";
import { buttonVariants } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { requireNivelado } from "@/lib/auth/dal";
import { HABILIDADES_MAPA, NIVELES_MAPA, construirMapa } from "@/lib/content/mapa";
import { getRetos, getRutas } from "@/lib/content/retos";
import { aMeta } from "@/lib/content/tipos";
import { areaDe } from "@/lib/nivelacion/toma";
import { estadosDe } from "@/lib/unlock";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Mapa" };

// Para cualquier persona, aunque no sea técnica: cómo se organiza la academia y dónde está parada.
// El estado de cada reto sale de lib/unlock (servidor); aquí solo se refleja.
export default async function MapaPage() {
  // I18: sin la toma 1 de la nivelación no hay mapa (servidor + base), igual que el catálogo.
  const usuario = await requireNivelado();
  const retos = getRetos().map(aMeta);
  const area = await areaDe(usuario.id);
  const { estados } = await estadosDe(usuario.id, retos);
  const esSuperadmin = usuario.rol === "superadmin";
  const mapa = construirMapa({ retos, rutas: getRutas(), estados, area, esSuperadmin });
  const actual = [...mapa.tronco, ...mapa.carriles.flatMap((c) => c.nodos)].find((n) => n.actual);

  return (
    <div className="space-y-14 sm:space-y-20">
      <header className="max-w-[70ch]">
        <p className="text-xs font-semibold uppercase tracking-[0.08em] text-neutral-700">Academy LoBueno</p>
        <h1 className="mt-2 border-t-[3px] border-neutral-950 pt-3 font-display text-4xl font-extrabold uppercase leading-[0.95] sm:text-6xl">
          Mapa de aprendizaje
        </h1>
        <p className="mt-4 text-lg text-neutral-700">
          Empiezas por el tronco común. Al terminarlo se abren todas las rutas a la vez: eliges la que más te
          sirva y la haces en orden. Aquí ves cada reto y en qué estado está para ti.
        </p>
        {actual && (
          <Link
            href={`/reto/${actual.slug}`}
            className={cn(buttonVariants({ variant: "primary" }), "mt-6 min-h-12 px-6 text-lg")}
          >
            {actual.estado === "en-curso" ? "Continuar reto" : "Empezar reto"}
            <span className="sr-only">
              {" "}
              {actual.orden}: {actual.titulo}
            </span>
            <Icon as={ArrowRight} />
          </Link>
        )}
        {esSuperadmin && (
          <p className="mt-4 border-l-[3px] border-neutral-950 bg-neutral-0 px-4 py-3 text-sm text-neutral-900">
            Vista de superadmin: puedes abrir cualquier reto, aunque todavía esté pendiente de verificar.
          </p>
        )}
      </header>

      {/* ── Los 3 niveles, como escalera ── */}
      <section aria-labelledby="niveles-titulo">
        <h2 id="niveles-titulo" className="font-display text-3xl font-bold">
          Tres niveles: de usar la IA a construir con ella
        </h2>
        <p className="mt-2 max-w-[70ch] text-lg text-neutral-700">
          Cada nivel es una forma de trabajar, no una dificultad abstracta. Para pasar al siguiente dominas el
          anterior.
        </p>
        <ol className="mt-8 grid gap-4 md:grid-cols-3 md:items-end">
          {NIVELES_MAPA.map((n) => (
            <li
              key={n.nivel}
              className={cn(
                "flex flex-col gap-3 border border-neutral-200 border-t-[3px] border-t-neutral-950 bg-neutral-0 p-5",
                n.nivel === 1 && "md:min-h-56",
                n.nivel === 2 && "md:min-h-72",
                n.nivel === 3 && "md:min-h-96",
              )}
            >
              <p className="font-display text-5xl font-extrabold leading-none text-neutral-900">
                <span className="sr-only">Nivel </span>
                {n.nivel}
              </p>
              <h3 className="font-display text-2xl font-bold leading-tight">{n.titulo}</h3>
              <p className="text-neutral-700">{n.linea}</p>
              <div className="mt-auto">
                <p className="text-xs font-semibold uppercase tracking-[0.08em] text-neutral-700">Herramientas</p>
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {n.herramientas.map((h) => (
                    <li key={h} className="rounded-pill bg-neutral-100 px-2.5 py-1 text-xs font-medium text-neutral-900">
                      {h}
                    </li>
                  ))}
                </ul>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* ── Tronco común ── */}
      {mapa.tronco.length > 0 && (
        <section aria-labelledby="tronco-titulo">
          <h2 id="tronco-titulo" className="font-display text-3xl font-bold">
            Tu punto de partida: el tronco común
          </h2>
          <p className="mt-2 max-w-[70ch] text-lg text-neutral-700">
            Es nivel 1 y se hace en orden. Los retos obligatorios abren las rutas; el opcional no frena a nadie.
          </p>
          <ol className="mt-8 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {mapa.tronco.map((n) => (
              <NodoReto key={n.id} nodo={n} />
            ))}
          </ol>
        </section>
      )}

      {/* ── Rutas ── */}
      {mapa.carriles.length > 0 && (
        <section aria-labelledby="rutas-titulo">
          <h2 id="rutas-titulo" className="font-display text-3xl font-bold">
            Después, eliges tu ruta
          </h2>
          <p className="mt-2 max-w-[70ch] text-lg text-neutral-700">
            Cada ruta sube de nivel y se hace en orden. Puedes hacer varias; ninguna te cierra las demás.
            {mapa.hayRecomendadas && " Las que más le sirven a tu área van primero."}
          </p>
          <ul className="mt-8 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {mapa.carriles.map((c) => (
              <li key={c.ruta.id}>
                <section
                  aria-labelledby={`ruta-${c.ruta.id}`}
                  className="flex h-full flex-col gap-4 border-t-[3px] border-neutral-950 bg-neutral-100/60 p-4 sm:p-5"
                >
                  <div>
                    <h3 id={`ruta-${c.ruta.id}`} className="font-display text-2xl font-bold leading-tight">
                      {c.ruta.titulo}
                    </h3>
                    <p className="mt-1 text-sm text-neutral-700">{c.ruta.paraQuien}</p>
                    {c.recomendada && (
                      <p className="mt-3 inline-flex w-fit items-center gap-1.5 rounded-pill bg-neutral-950 px-3 py-1 text-sm font-semibold text-neutral-0">
                        <Icon as={Star} size={14} />
                        Para tu área
                      </p>
                    )}
                  </div>
                  <ol className="flex flex-col gap-3">
                    {c.nodos.map((n) => (
                      <NodoReto key={n.id} nodo={n} />
                    ))}
                  </ol>
                </section>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ── Habilidades ── */}
      <section aria-labelledby="habilidades-titulo">
        <h2 id="habilidades-titulo" className="font-display text-3xl font-bold">
          Lo que vas construyendo, en orden
        </h2>
        <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {HABILIDADES_MAPA.map((h, i) => (
            <li key={h.titulo} className="border border-neutral-200 bg-neutral-0 p-4">
              <p className="tabular font-display text-3xl font-extrabold text-neutral-500" aria-hidden="true">
                {i + 1}
              </p>
              <h3 className="mt-1 text-lg font-bold">
                <span className="sr-only">{i + 1}. </span>
                {h.titulo}
              </h3>
              <p className="mt-1 text-sm text-neutral-700">{h.linea}</p>
            </li>
          ))}
        </ol>
        <p className="mt-6 text-sm text-neutral-700">Tu avance es privado: aquí no hay rankings.</p>
      </section>
    </div>
  );
}
