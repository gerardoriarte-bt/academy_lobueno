import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * Logo de LoBueno + "Academy". El PNG es gris oscuro sobre transparente:
 * sobre la barra `neutral-950` se invierte a blanco (`sobreOscuro`).
 */
export function Marca({ sobreOscuro = false, className }: { sobreOscuro?: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-3", className)}>
      <Image
        src="/LobuenoLogo.png"
        alt="LoBueno"
        width={871}
        height={123}
        priority
        className={cn("h-4 w-auto sm:h-5", sobreOscuro && "invert")}
      />
      <span
        className={cn(
          "border-l pl-3 font-display text-base font-medium leading-none sm:text-lg",
          sobreOscuro ? "border-neutral-700 text-neutral-0" : "border-neutral-300 text-neutral-900",
        )}
      >
        Academy
      </span>
    </span>
  );
}
