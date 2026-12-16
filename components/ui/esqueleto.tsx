import { cn } from "@/lib/utils";

/** Bloque gris de carga. Sin animación si la persona pidió menos movimiento. */
export function Bloque({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn("rounded-input bg-neutral-200 motion-safe:animate-pulse", className)} />;
}

/** Aviso de carga para lectores de pantalla; lo visual son los bloques. */
export function Cargando({ texto }: { texto: string }) {
  return (
    <p role="status" className="sr-only">
      {texto}
    </p>
  );
}

/** Tarjeta de reto en carga, con la misma altura aproximada que la real. */
export function TarjetaEsqueleto() {
  return (
    <div aria-hidden="true" className="flex h-64 flex-col gap-3 rounded-card border border-neutral-200 bg-neutral-0 p-5">
      <Bloque className="h-3 w-16" />
      <Bloque className="h-7 w-4/5" />
      <Bloque className="h-4 w-full" />
      <Bloque className="h-4 w-2/3" />
      <div className="mt-auto flex gap-2">
        <Bloque className="h-6 w-16 rounded-pill" />
        <Bloque className="h-6 w-24 rounded-pill" />
      </div>
    </div>
  );
}
