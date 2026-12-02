import Link from "next/link";
import {
  ArrowRight,
  Bot,
  Check,
  Clapperboard,
  Clock,
  FolderKanban,
  Gauge,
  LifeBuoy,
  ListChecks,
  Lock,
  Send,
  ShieldCheck,
  Star,
  Users,
  type LucideIcon,
} from "lucide-react";
import { getRetos, getRutas } from "@/lib/content/retos";
import { esRecomendada, rutasConConteo, textoNiveles } from "@/lib/content/rutas";
import { aMeta, type RetoMeta } from "@/lib/content/tipos";
import { NIVEL_LABEL } from "@/lib/content/taxonomia";
import { EstadoBadge } from "@/components/retos/estado-badge";
import { buttonVariants } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { requireNivelado } from "@/lib/auth/dal";
import { pasosEfectivos } from "@/lib/progress/caminos";
import { areaDe } from "@/lib/nivelacion/toma";
import { estadosDe, ordenCatalogo } from "@/lib/unlock";
import type { EstadoReto } from "@/lib/unlock/tipos";
import { cn } from "@/lib/utils";

const ICONO_RUTA: Record<string, LucideIcon> = {
  agentes: Bot,
  creativa: Clapperboard,
  "gestion-proyectos": FolderKanban,
};

const COMO_FUNCIONA: { icono: LucideIcon; titulo: string; texto: string }[] = [
  {
    icono: ListChecks,
    titulo: "Sigue los pasos",
    texto: "Cada paso te dice qué hacer y qué deberías ver en tu pantalla. Sin teoría de más.",
  },
  {
    icono: LifeBuoy,
    titulo: "Si te trabas, avisa",
    texto: "«Me trabé» le llega a Ger con el paso exacto. Nadie se queda atascado solo.",
  },
  {
    icono: Send,
    titulo: "Entrega y avanza",
    texto: "Subes una captura o un link de lo que hiciste y se abre el siguiente reto.",
  },
];

export default async function InicioPage() {
  // I18: sin la toma 1 de la nivelación no hay inicio (servidor + base). D12: el área recomienda, no limita.
  const usuario = await requireNivelado();
  const retos = getRetos().map(aMeta);
  const area = await areaDe(usuario.id);
  const rutas = rutasConConteo(getRutas(), retos);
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
              <Link
                href="/mapa"
                className="inline-flex min-h-11 items-center font-medium text-neutral-0 underline underline-offset-4 hover:text-neutral-300"
              >
                Ver el mapa de aprendizaje
              </Link>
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

      {/* ── Tu camino ── */}
      {troncoComun.length > 0 && (
        <section aria-labelledby="camino-titulo">
          <div className="max-w-[70ch]">
            <h2 id="camino-titulo" className="font-display text-3xl font-bold">
              Tu camino en el tronco común
            </h2>
            <p className="mt-2 text-lg text-neutral-700">
              {troncoComun.length} retos cortos, en orden. Cada uno se abre cuando entregas el anterior.
            </p>
          </div>
          <ol className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {troncoComun.map((r, i) => (
              <EtapaCamino
                key={r.id}
                reto={r}
                numero={i + 1}
                estado={estadoDe(r.id)}
                actual={proximo?.id === r.id}
              />
            ))}
          </ol>
          <p className="mt-4 inline-flex items-center gap-2 text-sm text-neutral-700">
            <Icon as={ShieldCheck} size={16} />
            Tu avance es privado: solo tú y Ger lo ven. Aquí no hay rankings.
          </p>
        </section>
      )}

      {/* ── Cómo funciona ── */}
      <section aria-labelledby="como-titulo" className="rounded-block border border-neutral-200 bg-neutral-0 p-6 sm:p-10">
        <h2 id="como-titulo" className="font-display text-3xl font-bold">
          Cómo funciona un reto
        </h2>
        <ol className="mt-8 grid gap-8 md:grid-cols-3">
          {COMO_FUNCIONA.map((p, i) => (
            <li key={p.titulo} className="flex gap-4">
              <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-neutral-900">
                <Icon as={p.icono} />
              </span>
              <div>
                <h3 className="text-xl font-bold">
                  <span className="tabular text-neutral-500">{i + 1}. </span>
                  {p.titulo}
                </h3>
                <p className="mt-1 text-neutral-700">{p.texto}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* ── Lo que viene después ── */}
      <section aria-labelledby="rutas-titulo">
        <div className="max-w-[70ch]">
          <h2 id="rutas-titulo" className="font-display text-3xl font-bold">
            Lo que viene después
          </h2>
          <p className="mt-2 text-lg text-neutral-700">
            Al terminar el tronco común se abren estas rutas. Elige la que más te sirva para tu trabajo; puedes
            hacer varias.{" "}
            <Link href="/mapa" className="font-medium text-neutral-900 underline underline-offset-4 hover:text-accent-800">
              Ver el mapa completo
            </Link>
          </p>
        </div>
        <ul className="mt-8 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rutas.map((ruta) => (
            <li key={ruta.id}>
              <article className="flex h-full flex-col gap-4 rounded-card border border-neutral-200 bg-neutral-0 p-6">
                <span className="inline-flex size-12 items-center justify-center rounded-card bg-neutral-950 text-neutral-0">
                  <Icon as={ICONO_RUTA[ruta.id] ?? Bot} />
                </span>
                <div>
                  <h3 className="text-xl font-bold">{ruta.titulo}</h3>
                  <p className="mt-1 text-neutral-700">{ruta.descripcion}</p>
                </div>
                <p className="flex items-start gap-2 text-sm text-neutral-900">
                  <Icon as={Users} size={16} className="mt-0.5 shrink-0" />
                  {ruta.paraQuien}
                </p>
                {esRecomendada(ruta, area) && (
                  <p className="inline-flex w-fit items-center gap-1.5 rounded-pill bg-neutral-950 px-3 py-1 text-sm font-semibold text-neutral-0">
                    <Icon as={Star} size={14} />
                    Recomendada para tu área
                  </p>
                )}
                <p className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-neutral-200 pt-4 text-sm text-neutral-700">
                  <span>
                    {ruta.retos} {ruta.retos === 1 ? "reto" : "retos"} · {textoNiveles(ruta)}
                  </span>
                  {!troncoTerminado && (
                    <span className="inline-flex items-center gap-1.5">
                      <Icon as={Lock} size={16} />
                      Se abre al terminar el tronco común
                    </span>
                  )}
                </p>
              </article>
            </li>
          ))}
        </ul>
      </section>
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

function EtapaCamino({
  reto,
  numero,
  estado,
  actual,
}: {
  reto: RetoMeta;
  numero: number;
  estado: EstadoReto;
  actual: boolean;
}) {
  const abierto = estado === "completado" || estado === "en-curso" || estado === "disponible";
  return (
    <li
      aria-current={actual ? "step" : undefined}
      className={cn(
        "relative flex flex-col gap-3 rounded-card p-5",
        actual && "border-2 border-neutral-900 bg-neutral-0",
        !actual && abierto && "border border-neutral-200 bg-neutral-0",
        !abierto && "border border-dashed border-neutral-300 bg-neutral-50",
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <span
          className={cn(
            "tabular inline-flex size-9 items-center justify-center rounded-full font-display text-lg font-bold",
            estado === "completado" ? "bg-neutral-900 text-neutral-0" : "bg-neutral-100 text-neutral-900",
          )}
          aria-hidden="true"
        >
          {estado === "completado" ? <Icon as={Check} size={18} /> : numero}
        </span>
        <EstadoBadge estado={estado} acento={false} />
      </div>
      <h3 className="text-xl font-bold">
        <span className="sr-only">Reto {numero}: </span>
        {reto.titulo}
      </h3>
      <p className="text-sm text-neutral-700">{reto.paraQueSirve}</p>
      <p className="mt-auto inline-flex items-center gap-1.5 text-sm text-neutral-700">
        <Icon as={Clock} size={16} />
        {reto.duracionMin} min
      </p>
      {abierto && (
        <Link
          href={`/reto/${reto.slug}`}
          className="font-medium text-neutral-900 underline underline-offset-2 after:absolute after:inset-0 after:rounded-card hover:text-accent-800"
        >
          {estado === "completado" ? "Repasar" : estado === "en-curso" ? "Continuar" : "Empezar"}
          <span className="sr-only"> reto {numero}: {reto.titulo}</span>
        </Link>
      )}
    </li>
  );
}
