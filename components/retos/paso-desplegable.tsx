"use client";

import { Check, ChevronDown, LifeBuoy } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { NOMBRE_CONTACTO } from "@/lib/contacto";
import { MOTIVOS_ME_TRABE, MOTIVO_LABEL, MAX_TEXTO_ME_TRABE } from "@/lib/ayuda/motivos";
import { cn } from "@/lib/utils";
import { enviarJson } from "./contexto-reto";

/**
 * Paso desplegable: `<button aria-expanded>` real. El estado vive en el padre
 * (abrir el siguiente al marcar hecho). «Me trabé» guarda persona, reto, paso y motivo (I21).
 */
export function PasoDesplegable({
  retoSlug,
  correoContacto,
  paso,
  numero,
  total,
  abierto,
  hecho,
  pendiente,
  onToggle,
  onMarcarHecho,
  onDesmarcar,
}: {
  retoSlug: string;
  correoContacto: string | null;
  /** `contenido` es el MDX del paso ya renderizado en el servidor. */
  paso: { id: string; titulo: string; contenido: React.ReactNode };
  numero: number;
  total: number;
  abierto: boolean;
  hecho: boolean;
  /** Hay una petición en curso para este paso: se bloquean los botones (doble clic). */
  pendiente: boolean;
  onToggle: () => void;
  onMarcarHecho: () => void;
  onDesmarcar: () => void;
}) {
  const [ayuda, setAyuda] = useState(false);
  const [motivo, setMotivo] = useState<string>("");
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [avisado, setAvisado] = useState(false);
  const [errorAyuda, setErrorAyuda] = useState<string | null>(null);
  const panelId = `paso-panel-${paso.id}`;

  async function enviarMeTrabe(e: React.FormEvent) {
    e.preventDefault();
    if (!motivo || enviando) return;
    setEnviando(true);
    setErrorAyuda(null);
    const r = await enviarJson(`/api/retos/${retoSlug}/me-trabe`, "POST", {
      pasoId: paso.id,
      motivo,
      texto: texto.trim() || null,
      intento: crypto.randomUUID(),
    });
    setEnviando(false);
    if (r.ok) setAvisado(true);
    else setErrorAyuda(r.mensaje);
  }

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
        <div className="space-y-4">{paso.contenido}</div>
        <div className="flex flex-wrap gap-3">
          {hecho ? (
            <Button variant="secondary" onClick={onDesmarcar} disabled={pendiente}>
              Desmarcar este paso
            </Button>
          ) : (
            <Button variant="primary" onClick={onMarcarHecho} disabled={pendiente}>
              <Icon as={Check} />
              Marcar como hecho
            </Button>
          )}
          <Button variant="ghost" aria-expanded={ayuda} aria-controls={`${panelId}-ayuda`} onClick={() => setAyuda((v) => !v)}>
            <Icon as={LifeBuoy} />
            Me trabé
          </Button>
        </div>
        {ayuda && (
          <div
            id={`${panelId}-ayuda`}
            role="region"
            aria-label="Ayuda para este paso"
            className="rounded-card border border-neutral-300 bg-neutral-100 p-4 text-neutral-900"
          >
            {avisado ? (
              <p role="status" className="font-semibold">
                Listo. Le avisamos a {NOMBRE_CONTACTO} que te trabaste en este paso.
              </p>
            ) : (
              <form onSubmit={enviarMeTrabe} className="space-y-3">
                <fieldset>
                  <legend className="font-semibold">Le pasa a casi todo el mundo. ¿Qué te pasó?</legend>
                  <div className="mt-2 space-y-1">
                    {MOTIVOS_ME_TRABE.map((m) => (
                      <label key={m} className="flex min-h-11 cursor-pointer items-center gap-3">
                        <input
                          type="radio"
                          name={`motivo-${paso.id}`}
                          value={m}
                          checked={motivo === m}
                          onChange={() => setMotivo(m)}
                          className="size-5 shrink-0 accent-neutral-900"
                        />
                        <span>{MOTIVO_LABEL[m]}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div>
                  <label htmlFor={`${panelId}-texto`} className="block text-sm font-medium">
                    Cuéntanos más (opcional)
                  </label>
                  <textarea
                    id={`${panelId}-texto`}
                    rows={2}
                    maxLength={MAX_TEXTO_ME_TRABE}
                    value={texto}
                    onChange={(e) => setTexto(e.target.value)}
                    className="mt-1 w-full rounded-input border border-neutral-300 bg-neutral-0 p-3 text-neutral-900"
                  />
                </div>
                <Button type="submit" variant="secondary" disabled={!motivo || enviando}>
                  Avisarle a {NOMBRE_CONTACTO}
                </Button>
                {errorAyuda && (
                  <p role="alert" className="text-sm font-medium text-error">
                    {errorAyuda}
                  </p>
                )}
              </form>
            )}
            <ol className="mt-4 list-decimal space-y-1 pl-5">
              <li>
                Revisa «Si algo falla», al final del reto:{" "}
                <a href="#si-algo-falla" className="font-medium underline underline-offset-2">
                  ir a «Si algo falla»
                </a>
                .
              </li>
              <li>
                Si sigue igual, avísale a {NOMBRE_CONTACTO}
                {correoContacto && (
                  <>
                    {" "}a{" "}
                    <a href={`mailto:${correoContacto}`} className="font-medium underline underline-offset-2">
                      {correoContacto}
                    </a>
                  </>
                )}{" "}
                y cuéntale en qué paso estás.
              </li>
            </ol>
          </div>
        )}
      </div>
    </li>
  );
}
