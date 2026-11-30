"use client";

import { ChevronDown, LifeBuoy } from "lucide-react";
import { useState } from "react";
import { Icon } from "@/components/ui/icon";
import { RichText } from "@/components/ui/rich-text";
import { cn } from "@/lib/utils";

/** Desplegable al final del reto, fondo accent-50, los 3 errores más comunes. */
export function SiAlgoFalla({
  items,
  abierto: abiertoInicial = false,
}: {
  items: { titulo: string; texto: string }[];
  abierto?: boolean;
}) {
  const [abierto, setAbierto] = useState(abiertoInicial);
  return (
    <section id="si-algo-falla" className="rounded-card bg-accent-50 text-neutral-900">
      <h2>
        <button
          type="button"
          aria-expanded={abierto}
          aria-controls="si-algo-falla-panel"
          onClick={() => setAbierto((v) => !v)}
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
      <div id="si-algo-falla-panel" hidden={!abierto} className="px-5 pb-5">
        <ul className="space-y-3">
          {items.map((it) => (
            <li key={it.titulo}>
              <span className="font-semibold">{it.titulo}: </span>
              <RichText texto={it.texto} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
