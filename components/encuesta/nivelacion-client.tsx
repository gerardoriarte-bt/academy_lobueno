"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { EncuestaLayout } from "@/components/encuesta/encuesta-layout";
import { Button, buttonVariants } from "@/components/ui/button";
import { PREGUNTAS_NIVELACION, type PreguntaNivelacion } from "@/lib/fixtures/nivelacion";
import { cn } from "@/lib/utils";

/**
 * PLACEHOLDER(S5): el nivel real lo calcula lib/nivelacion/score.ts (función pura,
 * golden set). Aquí el resultado es fijo y no depende de las respuestas.
 */
const RESULTADO_PLACEHOLDER = {
  frase: "Estás empezando: arrancamos por lo básico.",
  primerReto: "Prompts que sirven",
};

type Respuestas = Record<string, string[]>;

export function NivelacionClient() {
  const [indice, setIndice] = useState(0);
  const [respuestas, setRespuestas] = useState<Respuestas>({});
  const [terminada, setTerminada] = useState(false);
  const foco = useRef<HTMLHeadingElement>(null);

  const total = PREGUNTAS_NIVELACION.length;
  const pregunta = PREGUNTAS_NIVELACION[indice];
  const actual = respuestas[pregunta.id] ?? [];
  const contestada = actual.length > 0 && actual.some((x) => x.trim() !== "");

  function moverFoco() {
    requestAnimationFrame(() => foco.current?.focus());
  }
  function siguiente() {
    if (indice === total - 1) setTerminada(true);
    else setIndice(indice + 1);
    moverFoco();
  }
  function atras() {
    setIndice(Math.max(0, indice - 1));
    moverFoco();
  }

  if (terminada) {
    return (
      <div className="mx-auto max-w-[640px] rounded-block border border-neutral-200 bg-neutral-0 p-5 sm:p-8">
        <h2 ref={foco} tabIndex={-1} className="text-3xl font-bold">
          Tu punto de partida
        </h2>
        <p className="mt-3 text-xl text-neutral-900">{RESULTADO_PLACEHOLDER.frase}</p>
        <p className="mt-3 text-neutral-700">
          Te recomendamos empezar por «{RESULTADO_PLACEHOLDER.primerReto}». Son 30 minutos y no necesitas
          saber nada antes.
        </p>
        <p className="mt-3 rounded-input bg-neutral-100 p-3 text-sm text-neutral-700">
          Vista previa: este resultado es de ejemplo y todavía no depende de tus respuestas.
        </p>
        <Link href="/" className={cn(buttonVariants({ variant: "primary" }), "mt-6")}>
          Ir al inicio
        </Link>
      </div>
    );
  }

  return (
    <EncuestaLayout indice={indice} total={total} onAtras={atras}>
      <Pregunta
        key={pregunta.id}
        pregunta={pregunta}
        valor={actual}
        onCambio={(v) => setRespuestas((r) => ({ ...r, [pregunta.id]: v }))}
        refTitulo={foco}
      />
      <div className="mt-6">
        <Button variant="primary" disabled={!contestada && !pregunta.opcional} onClick={siguiente}>
          {indice === total - 1 ? "Terminar" : contestada || !pregunta.opcional ? "Siguiente" : "Omitir"}
        </Button>
      </div>
    </EncuestaLayout>
  );
}

function Pregunta({
  pregunta,
  valor,
  onCambio,
  refTitulo,
}: {
  pregunta: PreguntaNivelacion;
  valor: string[];
  onCambio: (v: string[]) => void;
  refTitulo: React.RefObject<HTMLHeadingElement | null>;
}) {
  const textoId = `${pregunta.id}-texto`;
  const encabezado = (
    <h2 ref={refTitulo} tabIndex={-1} className="text-2xl font-bold sm:text-3xl">
      {pregunta.texto}
    </h2>
  );

  if (pregunta.tipo === "texto") {
    return (
      <div>
        {encabezado}
        <label htmlFor={textoId} className="mb-1 mt-4 block text-sm font-medium text-neutral-700">
          Tu respuesta (opcional)
        </label>
        <textarea
          id={textoId}
          rows={5}
          value={valor[0] ?? ""}
          onChange={(e) => onCambio([e.target.value])}
          className="w-full rounded-input border border-neutral-300 bg-neutral-0 p-3 text-neutral-900"
        />
      </div>
    );
  }

  const multiple = pregunta.tipo === "multiple";
  const escala = pregunta.tipo === "escala";
  return (
    <fieldset>
      <legend className="w-full">{encabezado}</legend>
      {multiple && <p className="mt-2 text-sm text-neutral-700">Puedes marcar varias o ninguna.</p>}
      <div className={cn("mt-4 gap-2", escala ? "grid grid-cols-5" : "grid")}>
        {pregunta.opciones?.map((op) => {
          const marcada = valor.includes(op);
          return (
            <label
              key={op}
              className={cn(
                "flex min-h-12 cursor-pointer items-center gap-3 rounded-input border px-4 py-2 transition-colors duration-150 ease-out has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent-600",
                escala && "justify-center",
                marcada ? "border-neutral-950 bg-neutral-100" : "border-neutral-300 bg-neutral-0 hover:bg-neutral-50",
              )}
            >
              <input
                type={multiple ? "checkbox" : "radio"}
                name={pregunta.id}
                value={op}
                checked={marcada}
                onChange={(e) => {
                  if (multiple) onCambio(e.target.checked ? [...valor, op] : valor.filter((x) => x !== op));
                  else onCambio([op]);
                }}
                className={cn("size-5 accent-neutral-900", escala && "sr-only")}
              />
              <span className={cn(escala && "font-semibold tabular")}>{op}</span>
            </label>
          );
        })}
      </div>
      {escala && pregunta.escala && (
        <div className="mt-2 flex justify-between text-sm text-neutral-700">
          <span>1 · {pregunta.escala.min}</span>
          <span>5 · {pregunta.escala.max}</span>
        </div>
      )}
    </fieldset>
  );
}
