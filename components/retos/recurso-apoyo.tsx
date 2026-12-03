"use client";

import { NOMBRE_CONTACTO } from "@/lib/contacto";
import {
  BookOpen,
  Check,
  Code,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Languages,
  LayoutTemplate,
  Video,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { useAviso } from "./contexto-reto";
import { IDIOMA_LABEL, TIPO_RECURSO_LABEL, type TipoRecurso } from "@/lib/content/taxonomia";
import type { Recurso } from "@/lib/content/tipos";

const ICONO: Record<TipoRecurso, LucideIcon> = {
  guia: BookOpen,
  video: Video,
  plantilla: LayoutTemplate,
  documento: FileText,
  herramienta: Wrench,
  externo: ExternalLink,
};

/** Archivo de texto propio de la academia: se lee dentro de la herramienta, sin salir. */
function esTextoInterno(url: string) {
  return url.startsWith("/recursos/") && /\.(txt|md|csv)$/i.test(url);
}

/** Visor en ventana (dialog nativo: foco atrapado, Esc cierra) con copiar y descargar. */
function VisorTexto({
  url,
  titulo,
  className,
  onAbrir,
  children,
}: {
  url: string;
  titulo: string;
  className: string;
  onAbrir: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [texto, setTexto] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [copiado, setCopiado] = useState(false);

  async function abrir() {
    ref.current?.showModal();
    if (texto !== null) return;
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(String(r.status));
      setTexto(await r.text());
    } catch {
      setError(true);
    }
  }
  async function copiar() {
    if (!texto) return;
    await navigator.clipboard.writeText(texto);
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2000);
  }

  return (
    <>
      <button
        type="button"
        className={className}
        onClick={() => {
          onAbrir();
          void abrir();
        }}
      >
        {children}
        <span className="sr-only">(se abre en una ventana)</span>
      </button>
      <dialog
        ref={ref}
        aria-label={titulo}
        className="m-auto w-[min(56rem,calc(100vw-2rem))] max-h-[85vh] rounded-block bg-neutral-0 p-0 text-neutral-900 shadow-popover backdrop:bg-neutral-950/60"
      >
        <div className="flex max-h-[85vh] flex-col">
          <div className="flex items-start justify-between gap-4 border-b border-neutral-200 px-5 py-4">
            <h2 className="text-xl font-bold">{titulo}</h2>
            <form method="dialog">
              <button
                type="submit"
                className="inline-flex size-11 items-center justify-center rounded-input hover:bg-neutral-100"
                aria-label="Cerrar"
              >
                <Icon as={X} />
              </button>
            </form>
          </div>
          <div className="min-h-0 flex-1 overflow-auto bg-neutral-50 px-5 py-4">
            {error ? (
              <p role="alert">No pudimos abrir el archivo. Prueba con «Descargar» o avísale a {NOMBRE_CONTACTO}.</p>
            ) : texto === null ? (
              <p role="status" className="text-neutral-700">Cargando…</p>
            ) : (
              <pre className="whitespace-pre-wrap break-words font-mono text-sm leading-relaxed">{texto}</pre>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-neutral-200 px-5 py-3">
            <a
              href={url}
              download
              className="inline-flex min-h-11 items-center gap-2 font-medium text-neutral-900 underline underline-offset-2"
            >
              <Icon as={Download} size={16} />
              Descargar
            </a>
            <Button variant="secondary" onClick={copiar} disabled={!texto}>
              <Icon as={copiado ? Check : Copy} size={16} />
              <span aria-live="polite">{copiado ? "Copiado" : "Copiar todo"}</span>
            </Button>
          </div>
        </div>
      </dialog>
    </>
  );
}

/**
 * Ícono por tipo, título, duración e idioma si no es español.
 * Los textos propios (/recursos/*.txt) se abren en una ventana dentro de la academia;
 * lo externo abre en pestaña nueva.
 */
export function RecursoApoyo({ recurso }: { recurso: Recurso }) {
  const { tipo, titulo, url, idioma, duracionMin, paraQue, requiereCodigo } = recurso;
  const avisar = useAviso();
  const contenido = (
    <>
      <Icon as={ICONO[tipo]} className="text-neutral-700" />
      <span className="flex-1">
        <span className="block font-medium underline underline-offset-2">{titulo}</span>
        <span className="block text-sm text-neutral-700">
          {TIPO_RECURSO_LABEL[tipo]}
          {duracionMin ? ` · ${duracionMin} min` : ""}
        </span>
        {paraQue && <span className="mt-0.5 block text-sm text-neutral-900">{paraQue}</span>}
      </span>
      {requiereCodigo && (
        <span className="inline-flex items-center gap-1 rounded-pill bg-neutral-100 px-2 py-1 text-xs font-medium text-neutral-900">
          <Icon as={Code} size={14} />
          Requiere código
        </span>
      )}
      {idioma && idioma !== "es" && (
        <span className="inline-flex items-center gap-1 rounded-pill bg-neutral-100 px-2 py-1 text-xs font-medium text-neutral-900">
          <Icon as={Languages} size={14} />
          En {IDIOMA_LABEL[idioma].toLowerCase()}
        </span>
      )}
    </>
  );
  const clases =
    "flex min-h-11 w-full items-center gap-3 rounded-input border border-neutral-200 bg-neutral-0 px-3 py-2 text-left text-neutral-900 hover:bg-neutral-100";

  if (esTextoInterno(url)) {
    return (
      <VisorTexto
        url={url}
        titulo={titulo}
        className={clases}
        onAbrir={() => avisar("recurso_abierto", { recursoUrl: url, recursoTipo: tipo })}
      >
        {contenido}
      </VisorTexto>
    );
  }

  return (
    <a
      href={url}
      onClick={() => avisar("recurso_abierto", { recursoUrl: url, recursoTipo: tipo })}
      target="_blank"
      rel="noopener noreferrer"
      className={clases}
    >
      {contenido}
      <span className="sr-only">(se abre en una pestaña nueva)</span>
    </a>
  );
}
