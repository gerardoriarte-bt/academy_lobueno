import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * Logotipo Lo.BUENO (vector oficial del sistema de diseño Lo Bueno) + «Academy».
 * `sobreOscuro`: versión blanco-bright para la barra negro-neutro.
 */
export function Marca({ sobreOscuro = false, className }: { sobreOscuro?: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-3", className)}>
      <Image
        src={sobreOscuro ? "/marca/lobueno-logotipo-claro.svg" : "/marca/lobueno-logotipo.svg"}
        alt="LoBueno"
        width={1408}
        height={206}
        priority
        unoptimized
        className="h-4 w-auto sm:h-5"
      />
      <span
        className={cn(
          "border-l pl-3 font-display text-lg font-semibold uppercase leading-none tracking-[0.08em] sm:text-xl",
          sobreOscuro ? "border-neutral-500 text-neutral-0" : "border-neutral-300 text-neutral-900",
        )}
      >
        Academy
      </span>
    </span>
  );
}
