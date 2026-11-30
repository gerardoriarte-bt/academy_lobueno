import { Check, Circle, CircleDot, Clock, Lock } from "lucide-react";
import type { EstadoReto } from "@/lib/fixtures/tipos";
import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/utils";

/** Cada estado va con texto + ícono, nunca solo color (docs/ux-ui.md §3). */
export function EstadoBadge({ estado, acento = true }: { estado: EstadoReto; acento?: boolean }) {
  switch (estado) {
    case "completado":
      return (
        <span className="inline-flex items-center gap-2 text-sm font-semibold text-neutral-900">
          <span className="inline-flex size-6 items-center justify-center rounded-full bg-neutral-900 text-neutral-0">
            <Icon as={Check} size={16} />
          </span>
          Completado
        </span>
      );
    case "en-curso":
      return (
        <span
          className={cn(
            "inline-flex items-center gap-2 text-sm font-semibold",
            acento ? "text-accent-700" : "text-neutral-900",
          )}
        >
          <Icon as={CircleDot} />
          En curso
        </span>
      );
    case "disponible":
      return (
        <span className="inline-flex items-center gap-2 text-sm font-semibold text-neutral-900">
          <Icon as={Circle} />
          Disponible
        </span>
      );
    case "proximamente":
      return (
        <span className="inline-flex items-center gap-2 text-sm font-semibold text-neutral-700">
          <Icon as={Clock} />
          Próximamente
        </span>
      );
    case "bloqueado":
      return (
        <span className="inline-flex items-center gap-2 text-sm font-semibold text-neutral-700">
          <Icon as={Lock} />
          Bloqueado
        </span>
      );
  }
}
