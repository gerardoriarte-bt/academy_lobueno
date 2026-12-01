import Link from "next/link";
import { Clock, Gauge, Tag } from "lucide-react";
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

/**
 * Tarjeta de reto con los 4 estados. Si está abierta, toda la tarjeta es clicable
 * (enlace extendido sobre el CTA). Bloqueado: sin enlace, dice qué falta.
 * `acento=false` quita el naranja del borde (para respetar el máximo por vista).
 */
export function RetoCard({
  reto,
  estado,
  retoPrevio,
  acento = true,
}: {
  reto: RetoMeta;
  estado: EstadoReto;
  /** Reto que falta terminar para abrir este. */
  retoPrevio?: RetoMeta;
  acento?: boolean;
}) {
  const proximamente = estado === "proximamente";
  const bloqueado = estado === "bloqueado" || proximamente;
  return (
    <article
      className={cn(
        "relative flex h-full flex-col gap-3 rounded-card p-5",
        bloqueado && "border border-dashed border-neutral-300 bg-neutral-50",
        !bloqueado && "bg-neutral-0 hover:bg-neutral-50",
        estado === "en-curso" && (acento ? "border-2 border-accent-600" : "border-2 border-neutral-900"),
        (estado === "completado" || estado === "disponible") && "border border-neutral-200",
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-neutral-700">Reto {reto.orden}</p>
        <EstadoBadge estado={estado} acento={acento} />
      </div>
      <h3 className="text-lg font-bold sm:text-xl">{reto.titulo}</h3>
      <p className={cn("line-clamp-3", bloqueado ? "text-neutral-700" : "text-neutral-900")}>{reto.resumen}</p>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-neutral-700">
        <li className="inline-flex items-center gap-1.5">
          <Icon as={Clock} size={16} />
          {reto.duracionMin} min
        </li>
        <li className="inline-flex items-center gap-1.5">
          <Icon as={Gauge} size={16} />
          Nivel {reto.nivel} · {NIVEL_LABEL[reto.nivel]}
        </li>
        <li className="inline-flex items-center gap-1.5">
          <Icon as={Tag} size={16} />
          {reto.categorias.map((c) => CATEGORIA_LABEL[c]).join(" · ")}
        </li>
      </ul>
      <EtiquetasReto reto={reto} />
      {bloqueado ? (
        // TODO(S3): gate server-side (I4). Esto solo refleja el estado.
        <p className="mt-auto inline-flex items-start gap-2 border-t border-neutral-200 pt-3 text-sm font-medium text-neutral-900">
          {proximamente
            ? "Lo estamos preparando. Pronto podrás hacerlo."
            : reto.recorrido === "ruta" && retoPrevio?.recorrido === "tronco-comun"
              ? "Se abre al terminar el tronco común."
              : `Se abre al terminar${retoPrevio ? ` «${retoPrevio.titulo}»` : " el reto anterior"}.`}
        </p>
      ) : (
        <div className="mt-auto pt-1">
          <Link
            href={`/reto/${reto.slug}`}
            className={cn(
              buttonVariants({ variant: "secondary" }),
              "after:absolute after:inset-0 after:rounded-card",
            )}
          >
            {CTA[estado]}
            <span className="sr-only"> reto {reto.orden}: {reto.titulo}</span>
          </Link>
        </div>
      )}
    </article>
  );
}
