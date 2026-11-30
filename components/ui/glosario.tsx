"use client";

import { Popover } from "radix-ui";
import { createContext, useContext, useState } from "react";
import type { Glosario as TipoGlosario } from "@/lib/content/tipos";

const GlosarioContext = createContext<TipoGlosario>({});

/** Entrega el glosario (content/glosario.yml, cargado en el servidor) a los términos de abajo. */
export function GlosarioProvider({
  entradas,
  children,
}: {
  entradas: TipoGlosario;
  children: React.ReactNode;
}) {
  return <GlosarioContext.Provider value={entradas}>{children}</GlosarioContext.Provider>;
}

/** Término de glosario: subrayado punteado → popover de una línea + "Ver más". */
export function Glosario({ termino }: { termino: string }) {
  const [verMas, setVerMas] = useState(false);
  const entrada = useContext(GlosarioContext)[termino];
  if (!entrada) return <>{termino}</>;
  return (
    <Popover.Root onOpenChange={(abierto) => !abierto && setVerMas(false)}>
      <Popover.Trigger asChild>
        <button
          type="button"
          className="inline cursor-help rounded-sm p-0 font-medium text-inherit underline decoration-neutral-700 decoration-dotted decoration-2 underline-offset-4"
        >
          {entrada.termino}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          sideOffset={6}
          collisionPadding={16}
          className="z-50 w-72 max-w-[calc(100vw-32px)] rounded-card border border-neutral-200 bg-neutral-0 p-4 text-sm text-neutral-900 shadow-popover"
        >
          <p className="font-semibold">{entrada.termino}</p>
          <p className="mt-1 text-neutral-700">{entrada.corta}</p>
          {verMas ? (
            <p className="mt-2 text-neutral-700">{entrada.larga}</p>
          ) : (
            <button
              type="button"
              onClick={() => setVerMas(true)}
              className="mt-2 inline-flex min-h-6 items-center text-neutral-900 underline underline-offset-2 hover:text-accent-800"
            >
              Ver más
            </button>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
