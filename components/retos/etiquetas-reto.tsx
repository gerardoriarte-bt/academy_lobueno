import { Code, Languages, Laptop } from "lucide-react";
import { Icon } from "@/components/ui/icon";
import { etiquetasDe } from "@/lib/content/etiquetas";
import type { RetoMeta } from "@/lib/content/tipos";

const ICONO = { "requiere-codigo": Code, equipo: Laptop, "en-ingles": Languages } as const;

/** Etiquetas de requisitos (texto + ícono, nunca solo color). No muestra nada si no hay ninguna. */
export function EtiquetasReto({
  reto,
}: {
  reto: Pick<RetoMeta, "materiales" | "paraAprenderMas" | "requiereEquipo">;
}) {
  const etiquetas = etiquetasDe(reto);
  if (etiquetas.length === 0) return null;
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Requisitos del reto">
      {etiquetas.map((e) => (
        <li
          key={e.id}
          className="inline-flex items-center gap-1.5 rounded-pill border border-neutral-300 bg-neutral-0 px-2.5 py-1 text-xs font-medium text-neutral-900"
        >
          <Icon as={ICONO[e.id]} size={14} />
          {e.texto}
        </li>
      ))}
    </ul>
  );
}
