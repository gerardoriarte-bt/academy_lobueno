"use client";

import {
  BookOpen,
  Code,
  ExternalLink,
  FileText,
  Languages,
  LayoutTemplate,
  Video,
  Wrench,
  type LucideIcon,
} from "lucide-react";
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

/** Ícono por tipo, título, duración e idioma si no es español. Abre en pestaña nueva. */
export function RecursoApoyo({ recurso }: { recurso: Recurso }) {
  const { tipo, titulo, url, idioma, duracionMin, paraQue, requiereCodigo } = recurso;
  const avisar = useAviso();
  return (
    <a
      href={url}
      onClick={() => avisar("recurso_abierto", { recursoUrl: url, recursoTipo: tipo })}
      target="_blank"
      rel="noopener noreferrer"
      className="flex min-h-11 items-center gap-3 rounded-input border border-neutral-200 bg-neutral-0 px-3 py-2 text-neutral-900 hover:bg-neutral-100"
    >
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
      <span className="sr-only">(se abre en una pestaña nueva)</span>
    </a>
  );
}
