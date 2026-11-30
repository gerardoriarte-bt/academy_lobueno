import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getRetos } from "@/lib/content/retos";
import { aMeta } from "@/lib/content/tipos";
import { RetoCard } from "@/components/retos/reto-card";
import { buttonVariants } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { ProgressBar } from "@/components/ui/progress-bar";
import {
  PARTICIPANTE_EJEMPLO as yo,
  estadoDeReto,
  proximoReto,
  retoQueFalta,
} from "@/lib/fixtures/participante";
import { cn } from "@/lib/utils";

export default function InicioPage() {
  const retos = getRetos().map(aMeta);
  const troncoComun = retos.filter((r) => r.recorrido === "tronco-comun");
  const proximo = proximoReto(retos);
  const hechos = proximo ? (yo.pasosHechos[proximo.id] ?? []) : [];
  const siguientePaso = proximo?.pasos.find((p) => !hechos.includes(p.id));
  const completados = yo.retosCompletados.length;
  const recientes = retos.filter((r) => ["completado", "en-curso"].includes(estadoDeReto(r, retos)));

  return (
    <div className="space-y-10">
      <header>
        <h1 className="text-3xl font-bold sm:text-4xl">Hola, {yo.nombre}</h1>
        <p className="mt-2 text-lg text-neutral-700">Esto es lo que sigue en tu camino.</p>
      </header>

      {proximo && (
        <section aria-labelledby="proximo-titulo" className="rounded-block border border-neutral-200 bg-neutral-0 p-6 sm:p-8">
          <h2 id="proximo-titulo" className="text-sm font-semibold uppercase tracking-wide text-neutral-700">
            Lo próximo
          </h2>
          <p className="mt-2 font-display text-2xl font-bold sm:text-3xl">
            Reto {proximo.orden} · {proximo.titulo}
          </p>
          <p className="mt-2 max-w-[70ch] text-neutral-700">
            {siguientePaso
              ? `Vas en el paso ${hechos.length + 1} de ${proximo.pasos.length}: ${siguientePaso.titulo}.`
              : proximo.resumen}
          </p>
          <Link href={`/reto/${proximo.slug}`} className={cn(buttonVariants({ variant: "primary" }), "mt-5")}>
            Continuar reto
            <Icon as={ArrowRight} />
          </Link>
        </section>
      )}

      <section aria-labelledby="progreso-titulo" className="max-w-xl">
        <h2 id="progreso-titulo" className="mb-3 text-xl font-bold">
          Tu progreso en el tronco común
        </h2>
        <ProgressBar
          valor={completados}
          maximo={troncoComun.length}
          etiqueta={`${completados} de ${troncoComun.length} retos`}
          nombre="Progreso del tronco común"
        />
        <p className="mt-2 text-sm text-neutral-700">Solo tú ves tu avance.</p>
      </section>

      <section aria-labelledby="recientes-titulo">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="recientes-titulo" className="text-xl font-bold">
            Retos recientes
          </h2>
          <Link href="/catalogo" className="inline-flex min-h-11 items-center font-medium text-neutral-900 underline underline-offset-2 hover:text-accent-800">
            Ver el catálogo completo
          </Link>
        </div>
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {recientes.map((r) => (
            <li key={r.id}>
              <RetoCard reto={r} estado={estadoDeReto(r, retos)} retoPrevio={retoQueFalta(r, retos)} acento={false} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
