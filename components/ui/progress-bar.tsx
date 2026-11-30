import { cn } from "@/lib/utils";

/**
 * Relleno accent-600 sobre pista neutral-100, siempre con el número en texto
 * (docs/ux-ui.md §3). `etiqueta` es el texto visible: "1 de 4 retos".
 */
export function ProgressBar({
  valor,
  maximo,
  etiqueta,
  nombre,
  className,
}: {
  valor: number;
  maximo: number;
  etiqueta: string;
  /** Nombre accesible de la barra. */
  nombre: string;
  className?: string;
}) {
  const pct = maximo === 0 ? 0 : Math.round((valor / maximo) * 100);
  return (
    <div className={cn("w-full", className)}>
      <p className="tabular mb-2 text-sm font-medium text-neutral-700">{etiqueta}</p>
      <div
        role="progressbar"
        aria-label={nombre}
        aria-valuemin={0}
        aria-valuemax={maximo}
        aria-valuenow={valor}
        aria-valuetext={etiqueta}
        className="h-2 w-full overflow-hidden rounded-pill bg-neutral-100"
      >
        <div
          className="h-full rounded-pill bg-accent-600 transition-[width] duration-200 ease-out"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
