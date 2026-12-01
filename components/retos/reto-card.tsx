import Link from "next/link";
import { ArrowRight, Clock, Eye, Gauge, Tag } from "lucide-react";
import type { ReactNode } from "react";
import { buttonVariants } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { CATEGORIA_LABEL, NIVEL_LABEL } from "@/lib/content/taxonomia";
import type { RetoMeta } from "@/lib/content/tipos";
import type { EstadoReto } from "@/lib/unlock/tipos";
import { cn } from "@/lib/utils";
import { EstadoBadge } from "./estado-badge";
import { EtiquetasReto } from "./etiquetas-reto";

const CTA: Record<Exclude<EstadoReto, "bloqueado" | "proximamente">, string> = {
  completado: "Repasar",
  "en-curso": "Continuar",
  disponible: "Empezar",
};

/** Dato del reto (tiempo, nivel, categoría): chip gris lleno, distinto de los requisitos (borde). */
function Dato({ icono, children }: { icono: typeof Clock; children: ReactNode }) {
  return (
    <li className="inline-flex items-center gap-1.5 rounded-pill bg-neutral-200 px-2.5 py-1 text-xs font-medium text-neutral-900">
      <Icon as={icono} size={14} />
      {children}
    </li>
  );
}

/**
 * Tarjeta de reto. Jerarquía: ubicación y estado → título → para qué sirve → datos (chips grises)
 * → requisitos (chips con borde) → acción o qué falta para abrirlo.
 * Si está abierta, toda la tarjeta es clicable (enlace extendido sobre el CTA).
 * `vistaPrevia`: el superadmin puede abrir cualquier reto (D7) aunque para un participante esté cerrado.
 */
export function RetoCard({
  reto,
  estado,
  retoPrevio,
  acento = true,
  vistaPrevia = false,
}: {
  reto: RetoMeta;
  estado: EstadoReto;
  /** Reto que falta terminar para abrir este. */
  retoPrevio?: RetoMeta;
  acento?: boolean;
  vistaPrevia?: boolean;
}) {
  const proximamente = estado === "proximamente";
  const bloqueado = estado === "bloqueado" || proximamente;
  const motivo = proximamente
    ? "Lo estamos preparando. Pronto podrás hacerlo."
    : reto.recorrido === "ruta" && retoPrevio?.recorrido === "tronco-comun"
      ? "Se abre al terminar el tronco común."
      : `Se abre al terminar${retoPrevio ? ` «${retoPrevio.titulo}»` : " el reto anterior"}.`;

  return (
    <article
      className={cn(
        "relative flex h-full flex-col rounded-card p-5",
        bloqueado && "border border-dashed border-neutral-300 bg-neutral-50",
        !bloqueado && "bg-neutral-0 transition-colors hover:border-neutral-400",
        estado === "en-curso" && (acento ? "border-2 border-accent-600" : "border-2 border-neutral-900"),
        (estado === "completado" || estado === "disponible") && "border border-neutral-200",
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="tabular text-xs font-semibold uppercase tracking-wide text-neutral-600">Reto {reto.orden}</p>
        <EstadoBadge estado={estado} acento={acento} />
      </div>

      <h3 className={cn("mt-3 text-2xl font-bold leading-tight", bloqueado && "text-neutral-700")}>{reto.titulo}</h3>
      <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-neutral-700">{reto.resumen}</p>

      <ul className="mt-4 flex flex-wrap gap-1.5" aria-label="Datos del reto">
        <Dato icono={Clock}>{reto.duracionMin} min</Dato>
        <Dato icono={Gauge}>
          Nivel {reto.nivel} · {NIVEL_LABEL[reto.nivel]}
        </Dato>
        {reto.categorias.map((c) => (
          <Dato key={c} icono={Tag}>
            {CATEGORIA_LABEL[c]}
          </Dato>
        ))}
      </ul>

      <div className="mt-2">
        <EtiquetasReto reto={reto} />
      </div>

      <div className="mt-auto pt-4">
        {bloqueado ? (
          <div className="border-t border-neutral-200 pt-3">
            <p className="text-sm font-medium text-neutral-900">{motivo}</p>
            {vistaPrevia && (
              <Link
                href={`/reto/${reto.slug}`}
                className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-neutral-900 underline underline-offset-2 after:absolute after:inset-0 after:rounded-card hover:text-accent-800"
              >
                <Icon as={Eye} size={16} />
                Revisar como superadmin
                <span className="sr-only">: reto {reto.orden}, {reto.titulo}</span>
              </Link>
            )}
          </div>
        ) : (
          <Link
            href={`/reto/${reto.slug}`}
            className={cn(buttonVariants({ variant: "secondary" }), "after:absolute after:inset-0 after:rounded-card")}
          >
            {CTA[estado]}
            <Icon as={ArrowRight} size={16} />
            <span className="sr-only"> reto {reto.orden}: {reto.titulo}</span>
          </Link>
        )}
      </div>
    </article>
  );
}
