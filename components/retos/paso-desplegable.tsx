"use client";

import { Check, ChevronDown, LifeBuoy, Play } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DeberiasVer } from "@/components/ui/callout-deberias-ver";
import { Icon } from "@/components/ui/icon";
import { RichText } from "@/components/ui/rich-text";
import { CONTACTO_GER } from "@/lib/fixtures/participante";
import type { Paso } from "@/lib/fixtures/tipos";
import { cn } from "@/lib/utils";
import { RecursoApoyo } from "./recurso-apoyo";

/**
 * Paso desplegable: `<button aria-expanded>` real. El estado vive en el padre
 * (abrir el siguiente al marcar hecho). "Me trabé" no envía nada todavía.
 * TODO(S7): "Me trabé" debe emitir el evento `me_trabe` y avisar a Ger.
 */
export function PasoDesplegable({
  paso,
  numero,
  total,
  abierto,
  hecho,
  onToggle,
  onMarcarHecho,
  onDesmarcar,
}: {
  paso: Paso;
  numero: number;
  total: number;
  abierto: boolean;
  hecho: boolean;
  onToggle: () => void;
  onMarcarHecho: () => void;
  onDesmarcar: () => void;
}) {
  const [ayuda, setAyuda] = useState(false);
  const panelId = `paso-panel-${paso.id}`;
  return (
    <li
      className={cn(
        "rounded-card border bg-neutral-0",
        abierto ? "border-neutral-300" : "border-neutral-200",
      )}
    >
      <h3 className="text-base">
        <button
          type="button"
          id={`paso-btn-${paso.id}`}
          aria-expanded={abierto}
          aria-controls={panelId}
          onClick={onToggle}
          className="flex min-h-14 w-full items-center gap-3 rounded-card px-4 py-3 text-left sm:px-5"
        >
          <span
            className={cn(
              "inline-flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold",
              hecho ? "bg-neutral-900 text-neutral-0" : "bg-neutral-100 text-neutral-900",
            )}
          >
            {hecho ? <Icon as={Check} size={16} /> : <span className="tabular">{numero}</span>}
          </span>
          <span className="flex-1">
            <span className="block text-sm font-medium text-neutral-700">
              Paso <span className="tabular">{numero}</span> de <span className="tabular">{total}</span>
              {hecho && " · Hecho"}
            </span>
            <span className="block font-display text-lg font-bold">{paso.titulo}</span>
          </span>
          <Icon
            as={ChevronDown}
            className={cn("transition-transform duration-150 ease-out", abierto && "rotate-180")}
          />
        </button>
      </h3>
      <div id={panelId} hidden={!abierto} className="space-y-4 px-4 pb-5 sm:px-5 sm:pl-[68px]">
        {paso.texto.map((p, i) => (
          <p key={i} className="max-w-[70ch] text-neutral-700">
            <RichText texto={p} />
          </p>
        ))}
        {paso.videoDescripcion && (
          <figure className="overflow-hidden rounded-block border border-neutral-200">
            {/* MOCK (V0): aquí va el video mp4/webm sin audio (S3). */}
            <div className="flex aspect-video items-center justify-center bg-neutral-100 text-neutral-600">
              <Icon as={Play} size={32} />
            </div>
            <figcaption className="bg-neutral-0 px-4 py-3 text-sm text-neutral-700">
              Video sin audio: {paso.videoDescripcion}
            </figcaption>
          </figure>
        )}
        <DeberiasVer>
          <RichText texto={paso.deberiasVer} />
        </DeberiasVer>
        {paso.recursos && paso.recursos.length > 0 && (
          <ul className="space-y-2">
            {paso.recursos.map((r) => (
              <li key={r.titulo}>
                <RecursoApoyo recurso={r} />
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap gap-3">
          {hecho ? (
            <Button variant="secondary" onClick={onDesmarcar}>
              Desmarcar este paso
            </Button>
          ) : (
            <Button variant="primary" onClick={onMarcarHecho}>
              <Icon as={Check} />
              Marcar como hecho
            </Button>
          )}
          <Button variant="ghost" aria-expanded={ayuda} onClick={() => setAyuda((v) => !v)}>
            <Icon as={LifeBuoy} />
            Me trabé
          </Button>
        </div>
        {ayuda && (
          <div role="region" aria-label="Ayuda para este paso" className="rounded-card bg-accent-50 p-4 text-neutral-900">
            <p className="font-semibold">Le pasa a casi todo el mundo. Vamos por partes.</p>
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              <li>
                Revisa «Si algo falla», al final del reto:{" "}
                <a href="#si-algo-falla" className="font-medium underline underline-offset-2">
                  ir a «Si algo falla»
                </a>
                .
              </li>
              <li>
                Si sigue igual, escríbele a {CONTACTO_GER.nombre} a{" "}
                <a href={`mailto:${CONTACTO_GER.correo}`} className="font-medium underline underline-offset-2">
                  {CONTACTO_GER.correo}
                </a>{" "}
                y cuéntale en qué paso estás.
              </li>
            </ol>
          </div>
        )}
      </div>
    </li>
  );
}
