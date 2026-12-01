import { ArrowLeft } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { ProgressBar } from "@/components/ui/progress-bar";

/** Una pregunta por pantalla, barra de progreso y "Atrás". */
export function EncuestaLayout({
  indice,
  total,
  onAtras,
  atrasDeshabilitado = false,
  children,
}: {
  atrasDeshabilitado?: boolean;
  /** Base 0. */
  indice: number;
  total: number;
  onAtras: () => void;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto max-w-[640px]">
      <ProgressBar
        valor={indice + 1}
        maximo={total}
        etiqueta={`Pregunta ${indice + 1} de ${total}`}
        nombre="Avance de la encuesta"
      />
      <div className="mt-6 rounded-block border border-neutral-200 bg-neutral-0 p-5 sm:p-8">{children}</div>
      <div className="mt-4">
        <Button variant="ghost" onClick={onAtras} disabled={indice === 0 || atrasDeshabilitado}>
          <Icon as={ArrowLeft} />
          Atrás
        </Button>
      </div>
    </div>
  );
}
