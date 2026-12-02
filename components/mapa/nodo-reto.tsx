import Link from "next/link";
import { Clock } from "lucide-react";
import { EstadoBadge } from "@/components/retos/estado-badge";
import { Icon } from "@/components/ui/icon";
import { NIVEL_LABEL } from "@/lib/content/taxonomia";
import type { NodoMapa } from "@/lib/content/mapa";
import { cn } from "@/lib/utils";

const ACCION: Record<NodoMapa["estado"], string> = {
  completado: "Repasar",
  "en-curso": "Continuar",
  disponible: "Empezar",
  // Solo lo ve el superadmin (D7): abre cualquier reto como vista previa.
  bloqueado: "Revisar",
  proximamente: "Revisar",
};

/**
 * Un reto del mapa: número, título, nivel y el estado de ESTA persona (texto + ícono, nunca solo color).
 * `aria-current="step"` marca el reto en el que va. Si está abierto, toda la tarjeta enlaza al reto.
 */
export function NodoReto({ nodo }: { nodo: NodoMapa }) {
  const cerrado = nodo.estado === "bloqueado" || nodo.estado === "proximamente";
  return (
    <li
      aria-current={nodo.actual ? "step" : undefined}
      className={cn(
        "relative flex flex-col gap-2 rounded-card p-4",
        nodo.actual && "border-2 border-accent-600 bg-neutral-0",
        !nodo.actual && !cerrado && "border border-neutral-200 bg-neutral-0",
        !nodo.actual && cerrado && "border border-dashed border-neutral-300 bg-neutral-50",
      )}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="tabular inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-neutral-100 font-display text-lg font-bold text-neutral-900"
        >
          {nodo.orden}
        </span>
        <div className="min-w-0">
          <p className="font-bold leading-snug text-neutral-900">
            <span className="sr-only">Reto {nodo.orden}: </span>
            {nodo.enlace ? (
              <Link
                href={`/reto/${nodo.slug}`}
                className="underline underline-offset-2 after:absolute after:inset-0 hover:text-accent-800"
              >
                {nodo.titulo}
                <span className="sr-only"> ({ACCION[nodo.estado]})</span>
              </Link>
            ) : (
              nodo.titulo
            )}
          </p>
          <ul className="mt-1.5 flex flex-wrap gap-1.5">
            <li className="inline-flex items-center rounded-pill bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-900">
              Nivel {nodo.nivel} · {NIVEL_LABEL[nodo.nivel]}
            </li>
            {nodo.opcional && (
              <li className="inline-flex items-center gap-1 rounded-pill border border-neutral-300 px-2 py-0.5 text-xs font-medium text-neutral-900">
                <Icon as={Clock} size={12} />
                Opcional
              </li>
            )}
          </ul>
        </div>
      </div>
      <div className="pl-12">
        <EstadoBadge estado={nodo.estado} acento={false} />
        {nodo.actual && <span className="ml-2 text-sm font-semibold text-neutral-900">· Aquí vas</span>}
      </div>
    </li>
  );
}
