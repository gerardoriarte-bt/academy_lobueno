import { ArrowRight, Check, TrendingUp } from "lucide-react";
import Link from "next/link";
import type { Ref } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import type { ResultadoVista } from "@/lib/nivelacion/resultado-vista";
import { cn } from "@/lib/utils";

/**
 * Resultado de la evaluación inicial, estilo póster Lo Bueno (docs/ux-ui.md): titular grande, qué significa tu
 * nivel, fortalezas y qué mejorar (de SUS respuestas) y un solo botón rojo con el camino. Nunca un puntaje
 * numérico ni el perfil de la empresa (docs/nivelacion.md §7).
 * Headings: h2 = titular (recibe el foco), h3 = cada bloque.
 */
export function ResultadoNivelacion({
  vista,
  primerReto,
  refTitulo,
}: {
  vista: ResultadoVista;
  primerReto: { slug: string; titulo: string; enCurso?: boolean } | null;
  refTitulo?: Ref<HTMLHeadingElement>;
}) {
  return (
    <div className="mx-auto max-w-[760px] space-y-6">
      <section aria-labelledby="resultado-titular" className="rounded-block bg-neutral-950 p-6 text-neutral-0 sm:p-10">
        <div className="flex items-center gap-3 border-b border-neutral-500 pb-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- sello vectorial decorativo */}
          <img src="/marca/lobueno-sello-claro.svg" alt="" aria-hidden="true" className="size-10" />
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-neutral-300">
            Tu punto de partida · Nivel {vista.nivelTitulo.toLowerCase()}
          </p>
        </div>
        <h2
          id="resultado-titular"
          ref={refTitulo}
          tabIndex={-1}
          className="mt-6 font-display text-4xl font-extrabold uppercase leading-[0.95] text-neutral-0 sm:text-6xl"
        >
          {vista.titular}
        </h2>
      </section>

      <section
        aria-labelledby="resultado-significa"
        className="border-t-[3px] border-neutral-950 bg-neutral-0 p-5 sm:p-8"
      >
        <h3 id="resultado-significa" className="font-display text-2xl font-bold sm:text-3xl">
          Qué significa tu nivel
        </h3>
        <div className="mt-3 max-w-[70ch] space-y-2 text-lg text-neutral-900">
          {vista.significado.map((linea) => (
            <p key={linea}>{linea}</p>
          ))}
        </div>
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <section
          aria-labelledby="resultado-fortalezas"
          className="border-t-[3px] border-neutral-950 bg-neutral-0 p-5 sm:p-8"
        >
          <h3 id="resultado-fortalezas" className="font-display text-2xl font-bold sm:text-3xl">
            Tus fortalezas
          </h3>
          <ul className="mt-3 space-y-3">
            {vista.fortalezas.map((f) => (
              <li key={f} className="flex gap-3 text-neutral-900">
                <Icon as={Check} className="mt-1 shrink-0" />
                <span>{f}</span>
              </li>
            ))}
          </ul>
        </section>

        <section
          aria-labelledby="resultado-mejorar"
          className="border-t-[3px] border-neutral-950 bg-neutral-0 p-5 sm:p-8"
        >
          <h3 id="resultado-mejorar" className="font-display text-2xl font-bold sm:text-3xl">
            Qué mejorar
          </h3>
          <ul className="mt-3 space-y-3">
            {vista.mejoras.map((m) => (
              <li key={m.texto} className="flex gap-3 text-neutral-900">
                <Icon as={TrendingUp} className="mt-1 shrink-0" />
                <span>
                  {m.texto}
                  {m.recurso && (
                    <>
                      {" "}
                      <a href={m.recurso.href} target="_blank" rel="noreferrer" className="font-semibold underline underline-offset-2">
                        {m.recurso.etiqueta}
                        <span className="sr-only"> (se abre en una pestaña nueva)</span>
                      </a>
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section
        aria-labelledby="resultado-camino"
        className="border-t-[3px] border-neutral-950 bg-neutral-0 p-5 sm:p-8"
      >
        <h3 id="resultado-camino" className="font-display text-2xl font-bold sm:text-3xl">
          Tu camino recomendado
        </h3>
        {primerReto ? (
          <p className="mt-3 max-w-[70ch] text-lg text-neutral-900">
            {primerReto.enCurso ? "Sigue con el reto" : "Empieza por el reto"} «{primerReto.titulo}». Los retos se abren de
            a uno, en orden.
          </p>
        ) : (
          <p className="mt-3 max-w-[70ch] text-lg text-neutral-900">Muy pronto se abre tu primer reto.</p>
        )}
        {vista.rutas.length > 0 && (
          <p className="mt-2 max-w-[70ch] text-neutral-700">
            Después del tronco común, mira {vista.rutas.length === 1 ? "la ruta" : "las rutas"}{" "}
            {vista.rutas.map((r) => `«${r}»`).join(" y ")}, pensada{vista.rutas.length === 1 ? "" : "s"} para tu área.
          </p>
        )}
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
          {primerReto ? (
            <>
              <Link href={`/reto/${primerReto.slug}`} className={cn(buttonVariants({ variant: "primary" }), "min-h-12 px-6 text-lg")}>
                {primerReto.enCurso ? "Continuar reto" : "Empezar reto"}
                <span className="sr-only">: {primerReto.titulo}</span>
                <Icon as={ArrowRight} />
              </Link>
              <Link href="/" className="font-semibold text-neutral-900 underline underline-offset-4">
                Ir al inicio
              </Link>
            </>
          ) : (
            <Link href="/" className={cn(buttonVariants({ variant: "primary" }), "min-h-12 px-6 text-lg")}>
              Ir al inicio
            </Link>
          )}
        </div>
      </section>
    </div>
  );
}
