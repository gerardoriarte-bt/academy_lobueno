import Link from "next/link";
import type { Ref } from "react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Resultado en lenguaje humano. Nunca un puntaje numérico (docs/nivelacion.md §6). */
export function ResultadoNivelacion({
  titulo,
  frase,
  primerReto,
  refTitulo,
}: {
  titulo: string;
  frase: string;
  primerReto: { slug: string; titulo: string } | null;
  refTitulo?: Ref<HTMLHeadingElement>;
}) {
  return (
    <div className="mx-auto max-w-[640px] rounded-block border border-neutral-200 bg-neutral-0 p-5 sm:p-8">
      <h2 ref={refTitulo} tabIndex={-1} className="text-3xl font-bold">
        Tu punto de partida
      </h2>
      <p className="mt-3 text-xl text-neutral-900">
        Nivel {titulo.toLowerCase()}. {frase}
      </p>
      {primerReto && (
        <p className="mt-3 text-neutral-700">
          Empieza por el reto «{primerReto.titulo}». Los retos se abren de a uno, en orden, y este es el primero.
        </p>
      )}
      <Link href="/" className={cn(buttonVariants({ variant: "primary" }), "mt-6")}>
        Ir al inicio
      </Link>
    </div>
  );
}
