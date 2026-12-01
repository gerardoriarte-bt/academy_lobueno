"use client";

import { useRef, useState } from "react";
import { EncuestaLayout } from "@/components/encuesta/encuesta-layout";
import { ResultadoNivelacion } from "@/components/encuesta/resultado-nivelacion";
import { Button } from "@/components/ui/button";
import {
  ID_OTRA,
  MAX_TEXTO,
  normalizarOtra,
  OTRA_MAX,
  OTRA_MIN,
  PREGUNTAS,
  type PreguntaNivelacion,
} from "@/lib/nivelacion/cuestionario";
import type { ResultadoVista } from "@/lib/nivelacion/resultado-vista";
import { cn } from "@/lib/utils";

type Valores = Record<string, string[]>;

/**
 * Una pregunta por pantalla con «Atrás». Las respuestas viven SOLO en esta pantalla hasta el
 * último paso: un borrador a medias no es una toma y no se guarda nada (I18). El envío es uno
 * solo, al terminar; el servidor decide el nivel (nunca el cliente).
 */
export function NivelacionClient({ primerReto }: { primerReto: { slug: string; titulo: string; enCurso?: boolean } | null }) {
  const [indice, setIndice] = useState(0);
  const [valores, setValores] = useState<Valores>({});
  const [resultado, setResultado] = useState<ResultadoVista | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const foco = useRef<HTMLHeadingElement>(null);
  // Un doble clic no manda dos veces: el botón se deshabilita y, además, el servidor es idempotente.
  const enVuelo = useRef(false);

  const total = PREGUNTAS.length;
  const pregunta = PREGUNTAS[indice];
  const actual = valores[pregunta.id] ?? [];
  const textoOtra = normalizarOtra((pregunta.otraTexto ? valores[pregunta.otraTexto.clave]?.[0] : "") ?? "");
  const otraValida = textoOtra.length >= OTRA_MIN && textoOtra.length <= OTRA_MAX;
  const contestada =
    pregunta.tipo === "grilla"
      ? (pregunta.filas ?? []).every((f) => (valores[`${pregunta.id}:${f.id}`] ?? [])[0])
      : actual.length > 0 && actual.some((x) => x.trim() !== "") && (actual[0] !== ID_OTRA || !pregunta.otraTexto || otraValida);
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
      const respuestas: Record<string, string | string[] | Record<string, string>> = {};
      for (const p of PREGUNTAS) {
        const v = valores[p.id] ?? [];
        if (p.tipo === "grilla") {
          respuestas[p.id] = Object.fromEntries((p.filas ?? []).map((f) => [f.id, (valores[`${p.id}:${f.id}`] ?? [])[0] ?? ""]));
        } else if (p.tipo === "multiple") respuestas[p.id] = v;
        else if (p.tipo === "texto") {
          if (v[0]?.trim()) respuestas[p.id] = v[0];
        } else {
          respuestas[p.id] = v[0] ?? "";
          // «Otra» lleva su texto; con cualquier otra opción no se manda texto.
          if (p.otraTexto && v[0] === ID_OTRA) respuestas[p.otraTexto.clave] = normalizarOtra(valores[p.otraTexto.clave]?.[0] ?? "");
        }
      }
      const r = await fetch("/api/nivelacion", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ respuestas }),
      });
      const cuerpo = (await r.json().catch(() => ({}))) as { resultado?: ResultadoVista; error?: string };
      if (!r.ok || !cuerpo.resultado) {
        setError(cuerpo.error ?? "No pudimos guardar tus respuestas. Inténtalo de nuevo en un momento.");
        return;
      }
      setResultado(cuerpo.resultado);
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
    return <ResultadoNivelacion vista={resultado} primerReto={primerReto} refTitulo={foco} />;
  }

  return (
    <EncuestaLayout indice={indice} total={total} onAtras={atras} atrasDeshabilitado={enviando}>
      <Pregunta
        key={pregunta.id}
        pregunta={pregunta}
        valor={actual}
        valores={valores}
        onCambio={(v, clave = pregunta.id) => setValores((r) => ({ ...r, [clave]: v }))}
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
  valores,
  onCambio,
  refTitulo,
}: {
  pregunta: PreguntaNivelacion;
  valor: string[];
  valores: Valores;
  onCambio: (v: string[], clave?: string) => void;
  refTitulo: React.RefObject<HTMLHeadingElement | null>;
}) {
  const textoId = `${pregunta.id}-texto`;
  const encabezado = (
    <h2 ref={refTitulo} tabIndex={-1} className="text-2xl font-bold sm:text-3xl">
      {pregunta.texto}
    </h2>
  );

  if (pregunta.tipo === "grilla") {
    return (
      <div>
        {pregunta.nota && (
          <p className="mb-4 rounded-input border border-neutral-300 bg-neutral-50 p-3 text-neutral-900">{pregunta.nota}</p>
        )}
        {encabezado}
        <p className="mt-2 text-sm text-neutral-700">Elige una opción en cada herramienta.</p>
        <div className="mt-4 space-y-4">
          {pregunta.filas?.map((fila) => {
            const elegida = (valores[`${pregunta.id}:${fila.id}`] ?? [])[0];
            return (
              <fieldset key={fila.id}>
                <legend className="mb-1 font-semibold text-neutral-900">{fila.texto}</legend>
                <div className="grid gap-2 sm:grid-cols-3">
                  {pregunta.columnas?.map((col) => (
                    <label
                      key={col.id}
                      className={cn(
                        "flex min-h-12 cursor-pointer items-center gap-3 rounded-input border px-3 py-2 transition-colors duration-150 ease-out has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent-600",
                        elegida === col.id ? "border-neutral-950 bg-neutral-100" : "border-neutral-300 bg-neutral-0 hover:bg-neutral-50",
                      )}
                    >
                      <input
                        type="radio"
                        name={`${pregunta.id}-${fila.id}`}
                        value={col.id}
                        checked={elegida === col.id}
                        onChange={() => onCambio([col.id], `${pregunta.id}:${fila.id}`)}
                        className="size-5 accent-neutral-900"
                      />
                      <span>{col.texto}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            );
          })}
        </div>
      </div>
    );
  }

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
          maxLength={MAX_TEXTO}
          value={valor[0] ?? ""}
          onChange={(e) => onCambio([e.target.value])}
          className="w-full rounded-input border border-neutral-300 bg-neutral-0 p-3 text-neutral-900"
        />
      </div>
    );
  }

  const multiple = pregunta.tipo === "multiple";
  return (
    <fieldset>
      <legend className="w-full">{encabezado}</legend>
      {multiple && <p className="mt-2 text-sm text-neutral-700">Puedes marcar varias o ninguna.</p>}
      <div className="mt-4 grid gap-2">
        {pregunta.opciones?.map((op) => {
          const marcada = valor.includes(op.id);
          return (
            <label
              key={op.id}
              className={cn(
                "flex min-h-12 cursor-pointer items-center gap-3 rounded-input border px-4 py-2 transition-colors duration-150 ease-out has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent-600",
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
                className="size-5 accent-neutral-900"
              />
              <span>{op.texto}</span>
            </label>
          );
        })}
      </div>
      {pregunta.otraTexto && valor[0] === ID_OTRA && (
        <div className="mt-4">
          <label htmlFor={`${pregunta.id}-otra`} className="mb-1 block font-semibold text-neutral-900">
            {pregunta.otraTexto.etiqueta}
          </label>
          <input
            id={`${pregunta.id}-otra`}
            type="text"
            required
            minLength={OTRA_MIN}
            maxLength={OTRA_MAX}
            autoComplete="off"
            aria-describedby={`${pregunta.id}-otra-ayuda`}
            value={valores[pregunta.otraTexto.clave]?.[0] ?? ""}
            onChange={(e) => onCambio([e.target.value], pregunta.otraTexto?.clave)}
            className="min-h-11 w-full rounded-input border border-neutral-300 bg-neutral-0 px-3 text-neutral-900"
          />
          <p id={`${pregunta.id}-otra-ayuda`} className="mt-1 text-sm text-neutral-700">
            Escríbelo con tus palabras, entre {OTRA_MIN} y {OTRA_MAX} caracteres.
          </p>
        </div>
      )}
    </fieldset>
  );
}
