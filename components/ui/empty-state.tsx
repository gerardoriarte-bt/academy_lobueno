import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Icon } from "./icon";

/** Qué es esta sección + la acción para llenarla. Nunca una pantalla en blanco. */
export function EmptyState({
  icono,
  titulo,
  descripcion,
  accion,
}: {
  icono: LucideIcon;
  titulo: string;
  descripcion: string;
  accion?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-block border border-dashed border-neutral-300 bg-neutral-0 px-6 py-12 text-center">
      <Icon as={icono} size={28} className="text-neutral-400" />
      <h2 className="text-xl font-bold">{titulo}</h2>
      <p className="max-w-[60ch] text-neutral-700">{descripcion}</p>
      {accion}
    </div>
  );
}
