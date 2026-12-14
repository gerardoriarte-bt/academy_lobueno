import Link from "next/link";
import {
  ArrowRight,
  Clock,
  Gauge,
} from "lucide-react";
import { getRutas } from "@/lib/content/retos";
import type { RetoMeta } from "@/lib/content/tipos";
import { NIVEL_LABEL } from "@/lib/content/taxonomia";
import { buttonVariants } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { requireNivelado } from "@/lib/auth/dal";
import { pasosEfectivos } from "@/lib/progress/caminos";
import { areaDe } from "@/lib/nivelacion/toma";
import { estadosDe, ordenCatalogo } from "@/lib/unlock";
import { retosVigentesMeta } from "@/lib/verificacion";
import type { EstadoReto } from "@/lib/unlock/tipos";
import { cn } from "@/lib/utils";
import { NIVELES_MAPA, construirMapa } from "@/lib/content/mapa";
import { MapaAnimado } from "@/components/inicio/mapa-animado";



export default async function InicioPage() {
  // I18: sin la toma 1 de la nivelación no hay inicio (servidor + base). D12: el área recomienda, no limita.
  const usuario = await requireNivelado();
  const retos = await retosVigentesMeta();
  const area = await areaDe(usuario.id);
  const { estados, datos } = await estadosDe(usuario.id, retos);
  const estadoDe = (id: string) => estados.get(id)!.estado;

  const troncoComun = retos.filter((r) => r.recorrido === "tronco-comun").sort((a, b) => a.orden - b.orden);
  const retosOrdenados = ordenCatalogo(retos);
  const proximo =
    retosOrdenados.find((r) => estadoDe(r.id) === "en-curso") ??
    retosOrdenados.find((r) => estadoDe(r.id) === "disponible");
  const hechos = proximo ? (datos.pasosHechos.get(proximo.id) ?? new Set<string>()) : new Set<string>();
  // Solo cuentan los pasos comunes y los del camino elegido (D13).
  const pasosDelProximo = proximo ? pasosEfectivos(proximo.pasos, datos.caminos.get(proximo.id)) : [];
  const siguientePaso = pasosDelProximo.find((p) => !hechos.has(p.id));
  const completados = troncoComun.filter((r) => estadoDe(r.id) === "completado").length;
  // Las rutas se abren al terminar los retos que bloquean del tronco común (D12, D14).
  const troncoQueBloquea = troncoComun.filter((r) => r.bloquea);
  const troncoTerminado =
    troncoQueBloquea.length > 0 && troncoQueBloquea.every((r) => estadoDe(r.id) === "completado");
  const nombre = usuario.nombre?.trim().split(/\s+/)[0] || usuario.email.split("@")[0];
  const mapa = construirMapa({ retos, rutas: getRutas(), estados, area, esSuperadmin: usuario.rol === "superadmin" });
  const pct = troncoComun.length === 0 ? 0 : Math.round((completados / troncoComun.length) * 100);

  return (
    <div className="space-y-14 sm:space-y-20">
      {/* ── Portada estilo póster Lo Bueno: una sola acción principal (el único rojo) ── */}
      <section
        aria-labelledby="inicio-titulo"
        className="overflow-hidden rounded-block bg-neutral-950 text-neutral-0"
      >
        <div className="grid gap-10 p-6 sm:p-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-14 lg:p-14">
          <div className="flex flex-col justify-center">
            <div className="flex items-center gap-3 border-b border-neutral-500 pb-3">
              {/* eslint-disable-next-line @next/next/no-img-element -- sello vectorial decorativo */}
              <img src="/marca/lobueno-sello-claro.svg" alt="" aria-hidden="true" className="size-10" />
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-neutral-300">
                Academy LoBueno · Hola, {nombre}
              </p>
            </div>
            <h1
              id="inicio-titulo"
              className="mt-6 font-display text-5xl font-extrabold uppercase leading-[0.95] text-neutral-0 sm:text-6xl"
            >
              {troncoTerminado ? (
                <>Lo bueno de tener la base es que ahora eliges hacia dónde crecer.</>
              ) : (
                <>Lo bueno de la IA es que trabaja para ti.</>
              )}
            </h1>
            <p className="mt-4 max-w-[60ch] text-lg text-neutral-300">
              Retos de 30 a 60 minutos, paso a paso, con tu propio trabajo. Al terminar cada uno te quedas con
              algo que sigues usando: una plantilla, un asistente, un flujo.
            </p>

            {troncoComun.length > 0 && (
              <div className="mt-8 max-w-md">
                <p className="tabular text-sm font-medium text-neutral-300">
                  Tronco común: {completados} de {troncoComun.length} retos
                </p>
                <div
                  role="progressbar"
                  aria-label="Progreso del tronco común"
                  aria-valuemin={0}
                  aria-valuemax={troncoComun.length}
                  aria-valuenow={completados}
                  aria-valuetext={`${completados} de ${troncoComun.length} retos`}
                  className="mt-2 h-2 w-full overflow-hidden rounded-pill bg-neutral-700"
                >
                  <div className="h-full rounded-pill bg-neutral-0" style={{ width: `${pct}%` }} />
                </div>
              </div>
            )}

            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
              {proximo ? (
                <Link
                  href={`/reto/${proximo.slug}`}
                  className={cn(buttonVariants({ variant: "primary" }), "min-h-12 px-6 text-lg")}
                >
                  {estadoDe(proximo.id) === "en-curso" ? "Continuar reto" : "Empezar reto"}
                  <span className="sr-only"> {proximo.orden}: {proximo.titulo}</span>
                  <Icon as={ArrowRight} />
                </Link>
              ) : (
                <Link href="/catalogo" className={cn(buttonVariants({ variant: "primary" }), "min-h-12 px-6 text-lg")}>
                  Ver los retos
                  <Icon as={ArrowRight} />
                </Link>
              )}
              {proximo && (
                <Link
                  href="/catalogo"
                  className="inline-flex min-h-11 items-center font-medium text-neutral-0 underline underline-offset-4 hover:text-neutral-300"
                >
                  Ver todos los retos
                </Link>
              )}
            </div>
          </div>

          {proximo && <TarjetaProximo
              reto={proximo}
              estado={estadoDe(proximo.id)}
              siguientePaso={siguientePaso}
              pasosDelCamino={pasosDelProximo}
            />}
        </div>
      </section>

      {/* ── Cómo aprovechar la academia: tronco → ruta → nivel, animado ── */}
      <MapaAnimado
        mapa={mapa}
        niveles={NIVELES_MAPA.map(({ nivel, titulo }) => ({ nivel, titulo }))}
        troncoTerminado={troncoTerminado}
      />
    </div>
  );
}

/** `[[termino]]` o `[[termino|texto]]` → texto plano (fuera del cuerpo MDX no hay tooltip). */
function sinMarcasGlosario(texto: string) {
  return texto.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_m, t: string, v?: string) => v ?? t);
}

function TarjetaProximo({
  reto,
  estado,
  siguientePaso,
  pasosDelCamino,
}: {
  reto: RetoMeta;
  estado: EstadoReto;
  siguientePaso?: { id: string; titulo: string };
  /** Los pasos que cuentan para la persona: los comunes y los de su camino. */
  pasosDelCamino: { id: string }[];
}) {
  const enCurso = estado === "en-curso";
  const numeroPaso = siguientePaso ? pasosDelCamino.findIndex((p) => p.id === siguientePaso.id) + 1 : 0;
  return (
    <aside
      aria-labelledby="proximo-titulo"
      className="flex flex-col gap-4 rounded-card border border-neutral-700 bg-neutral-900 p-6 sm:p-8"
    >
      <p className="text-sm font-semibold uppercase tracking-wide text-neutral-300">
        {enCurso ? "Donde quedaste" : "Lo próximo"}
      </p>
      <h2 id="proximo-titulo" className="font-display text-2xl font-bold text-neutral-0 sm:text-3xl">
        Reto {reto.orden} · {reto.titulo}
      </h2>
      <p className="text-neutral-300">{reto.paraQueSirve}</p>
      <ul className="flex flex-wrap gap-2 text-sm">
        <li className="inline-flex items-center gap-1.5 rounded-pill border border-neutral-700 px-3 py-1">
          <Icon as={Clock} size={16} />
          {reto.duracionMin} min
        </li>
        <li className="inline-flex items-center gap-1.5 rounded-pill border border-neutral-700 px-3 py-1">
          <Icon as={Gauge} size={16} />
          Nivel {reto.nivel} · {NIVEL_LABEL[reto.nivel]}
        </li>
        {reto.herramientas.slice(0, 2).map((h) => (
          <li key={h} className="rounded-pill border border-neutral-700 px-3 py-1 capitalize">
            {h}
          </li>
        ))}
      </ul>
      <div className="mt-auto border-t border-neutral-700 pt-4">
        {enCurso && siguientePaso ? (
          <>
            <p className="tabular text-sm text-neutral-300">
              Paso {numeroPaso} de {pasosDelCamino.length}
            </p>
            <p className="mt-1 font-medium">{siguientePaso.titulo}</p>
          </>
        ) : (
          <>
            <p className="tabular text-sm text-neutral-300">{pasosDelCamino.length} pasos guiados · Al final:</p>
            <p className="mt-1 font-medium">{sinMarcasGlosario(reto.entrega.instruccion)}</p>
          </>
        )}
      </div>
    </aside>
  );
}

