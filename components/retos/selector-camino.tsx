"use client";

import { Check, Route } from "lucide-react";
import { Icon } from "@/components/ui/icon";
import { RichText } from "@/components/ui/rich-text";
import type { CaminoReto } from "@/lib/content/tipos";
import { cn } from "@/lib/utils";

/**
 * Selector de camino (D13, docs/ux-ui.md §6): una tarjeta por camino con su nombre, los requisitos
 * recomendados y un botón «Elegir». Cambiar de camino se puede siempre; lo ya hecho en los pasos
 * comunes se conserva (I26). Ningún camino bloquea: los requisitos son recomendados (D14).
 */
export function SelectorCamino({
  caminos,
  elegido,
  pendiente,
  error,
  onElegir,
}: {
  caminos: CaminoReto[];
  elegido: string | null;
  /** Hay una petición en curso: se deshabilitan los botones (doble clic). */
  pendiente: boolean;
  error: string | null;
  onElegir: (id: string) => void;
}) {
  return (
    <section aria-labelledby="camino-titulo" className="rounded-card border border-neutral-200 bg-neutral-0 p-5 sm:p-6">
      <h2 id="camino-titulo" className="flex items-center gap-2 text-xl font-bold">
        <Icon as={Route} />
        Elige tu camino
      </h2>
      <p className="mt-2 max-w-[70ch] text-neutral-700">
        Es el mismo reto con distintas herramientas. Elige la que tengas a mano; puedes cambiar cuando quieras y
        lo que ya hiciste en los pasos comunes se conserva.
      </p>
      <ul className="mt-4 grid gap-3 md:grid-cols-2">
        {caminos.map((c) => {
          const activo = c.id === elegido;
          return (
            <li
              key={c.id}
              className={cn(
                "flex flex-col gap-3 rounded-card p-4",
                activo ? "border-2 border-neutral-900 bg-neutral-0" : "border border-neutral-200 bg-neutral-50",
              )}
            >
              <h3 className="text-lg font-bold">
                <RichText texto={c.titulo} />
              </h3>
              {c.requisitos.length > 0 && (
                <div>
                  <p className="text-sm font-semibold text-neutral-700">Te recomendamos tener</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-neutral-900">
                    {c.requisitos.map((r) => (
                      <li key={r}>
                        <RichText texto={r} />
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="mt-auto">
                {activo ? (
                  <p className="inline-flex min-h-11 items-center gap-2 font-semibold text-neutral-900">
                    <Icon as={Check} />
                    Camino elegido
                  </p>
                ) : (
                  <button
                    type="button"
                    disabled={pendiente}
                    onClick={() => onElegir(c.id)}
                    className="inline-flex min-h-11 items-center justify-center rounded-input border border-neutral-300 bg-neutral-0 px-4 font-medium text-neutral-900 hover:bg-neutral-100 disabled:opacity-60"
                  >
                    Elegir
                    <span className="sr-only"> el camino {c.titulo}</span>
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {error && (
        <p role="alert" className="mt-3 text-sm font-medium text-error">
          {error}
        </p>
      )}
    </section>
  );
}
