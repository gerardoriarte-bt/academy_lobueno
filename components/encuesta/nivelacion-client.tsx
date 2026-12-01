"use client";

import { useRef, useState } from "react";
import { EncuestaLayout } from "@/components/encuesta/encuesta-layout";
import { ResultadoNivelacion } from "@/components/encuesta/resultado-nivelacion";
import { Button } from "@/components/ui/button";
import { MAX_TEXTO_P10, PREGUNTAS, type PreguntaNivelacion } from "@/lib/nivelacion/cuestionario";
import { cn } from "@/lib/utils";

type Valores = Record<string, string[]>;
type Resultado = { titulo: string; frase: string };

/**
 * Una pregunta por pantalla con «Atrás». Las respuestas viven SOLO en esta pantalla hasta el
 * último paso: un borrador a medias no es una toma y no se guarda nada (I18). El envío es uno
 * solo, al terminar; el servidor decide el nivel (nunca el cliente).
 */
export function NivelacionClient({ primerReto }: { primerReto: { slug: string; titulo: string } | null }) {
  const [indice, setIndice] = useState(0);
  const [valores, setValores] = useState<Valores>({});
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const foco = useRef<HTMLHeadingElement>(null);
  // Un doble clic no manda dos veces: el botón se deshabilita y, además, el servidor es idempotente.
  const enVuelo = useRef(false);

  const total = PREGUNTAS.length;
  const pregunta = PREGUNTAS[indice];
  const actual = valores[pregunta.id] ?? [];
  const contestada = actual.length > 0 && actual.some((x) => x.trim() !== "");
  const ultima = indice === total - 1;

  function moverFoco() {
    requestAnimationFrame(() => foco.current?.focus());
  }

  async function enviar() {
    if (enVuelo.current) return;
    enVuelo.current = true;
    setEnviando(true);
    setError(null);
    try {
      const respuestas: Record<string, string | string[]> = {};
      for (const p of PREGUNTAS) {
        const v = valores[p.id] ?? [];
        if (p.tipo === "multiple") respuestas[p.id] = v;
        else if (p.tipo === "texto") {
          if (v[0]?.trim()) respuestas[p.id] = v[0];
        } else respuestas[p.id] = v[0] ?? "";
      }
      const r = await fetch("/api/nivelacion", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ respuestas }),
      });
      const cuerpo = (await r.json().catch(() => ({}))) as Partial<Resultado> & { error?: string };
      if (!r.ok || !cuerpo.titulo || !cuerpo.frase) {
        setError(cuerpo.error ?? "No pudimos guardar tus respuestas. Inténtalo de nuevo en un momento.");
        return;
      }
      setResultado({ titulo: cuerpo.titulo, frase: cuerpo.frase });
      moverFoco();
    } catch {
      setError("No pudimos guardar tus respuestas. Revisa tu conexión e inténtalo de nuevo.");
    } finally {
      enVuelo.current = false;
      setEnviando(false);
    }
  }

  function siguiente() {
    if (ultima) void enviar();
    else {
      setIndice(indice + 1);
      moverFoco();
    }
  }
  function atras() {
    setError(null);
    setIndice(Math.max(0, indice - 1));
    moverFoco();
  }

  if (resultado) {
    return <ResultadoNivelacion titulo={resultado.titulo} frase={resultado.frase} primerReto={primerReto} refTitulo={foco} />;
  }

  return (
    <EncuestaLayout indice={indice} total={total} onAtras={atras} atrasDeshabilitado={enviando}>
      <Pregunta
        key={pregunta.id}
        pregunta={pregunta}
        valor={actual}
        onCambio={(v) => setValores((r) => ({ ...r, [pregunta.id]: v }))}
        refTitulo={foco}
      />
      {error && (
        <p role="alert" className="mt-4 rounded-input border border-error bg-neutral-0 p-3 text-error">
          {error}
        </p>
      )}
      <div className="mt-6">
        <Button variant="primary" disabled={(!contestada && !pregunta.opcional) || enviando} onClick={siguiente}>
          {enviando ? "Guardando…" : ultima ? "Terminar" : contestada || !pregunta.opcional ? "Siguiente" : "Omitir"}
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
          maxLength={MAX_TEXTO_P10}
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
      {escala && pregunta.escala && (
        <p className="mt-2 text-sm text-neutral-700">
          Elige de 1 ({pregunta.escala.min.toLowerCase()}) a 5 ({pregunta.escala.max.toLowerCase()}).
        </p>
      )}
      <div className={cn("mt-4 gap-2", escala ? "grid grid-cols-5" : "grid")}>
        {pregunta.opciones?.map((op) => {
          const marcada = valor.includes(op.id);
          return (
            <label
              key={op.id}
              className={cn(
                "flex min-h-12 cursor-pointer items-center gap-3 rounded-input border px-4 py-2 transition-colors duration-150 ease-out has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent-600",
                escala && "justify-center",
                marcada ? "border-neutral-950 bg-neutral-100" : "border-neutral-300 bg-neutral-0 hover:bg-neutral-50",
              )}
            >
              <input
                type={multiple ? "checkbox" : "radio"}
                name={pregunta.id}
                value={op.id}
                checked={marcada}
                onChange={(e) => {
                  if (multiple) onCambio(e.target.checked ? [...valor, op.id] : valor.filter((x) => x !== op.id));
                  else onCambio([op.id]);
                }}
                className={cn("size-5 accent-neutral-900", escala && "sr-only")}
              />
              <span className={cn(escala && "font-semibold tabular")}>{op.texto}</span>
            </label>
          );
        })}
      </div>
      {escala && pregunta.escala && (
        <div className="mt-2 flex justify-between text-sm text-neutral-700" aria-hidden="true">
          <span>1 · {pregunta.escala.min}</span>
          <span>5 · {pregunta.escala.max}</span>
        </div>
      )}
    </fieldset>
  );
}
