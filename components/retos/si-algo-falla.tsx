"use client";

import { ChevronDown, LifeBuoy } from "lucide-react";
import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import { useAviso } from "./contexto-reto";
import { cn } from "@/lib/utils";

/** Desplegable al final del reto, fondo accent-50, los 3 errores más comunes. */
export function SiAlgoFalla({
  children,
  abierto: abiertoInicial = false,
}: {
  /** La lista de errores, ya renderizada desde el MDX del reto. */
  children: React.ReactNode;
  abierto?: boolean;
}) {
  const [abierto, setAbierto] = useState(abiertoInicial);
  const avisar = useAviso();
  return (
    <section id="si-algo-falla" className="rounded-card border border-neutral-300 bg-neutral-100 text-neutral-900">
      <h2>
        <button
          type="button"
          aria-expanded={abierto}
          aria-controls="si-algo-falla-panel"
          onClick={() => {
            if (!abierto) avisar("ayuda_abierta");
            setAbierto((v) => !v);
          }}
          className="flex min-h-11 w-full items-center gap-3 rounded-card px-5 py-4 text-left font-display text-lg font-bold"
        >
          <Icon as={LifeBuoy} />
          <span className="flex-1">Si algo falla</span>
          <Icon
            as={ChevronDown}
            className={cn("transition-transform duration-150 ease-out", abierto && "rotate-180")}
          />
        </button>
      </h2>
      <div id="si-algo-falla-panel" hidden={!abierto} className="space-y-3 px-5 pb-5 [&_ul]:text-neutral-900">
        {children}
      </div>
    </section>
  );
}
