"use client";

import { ArrowRight, Check, Clock, MessageSquareWarning } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { RichText } from "@/components/ui/rich-text";
import type { RetoMeta } from "@/lib/content/tipos";
import { MAX_BYTES_IMAGEN } from "@/lib/entregas/imagen-limites";
import { cn } from "@/lib/utils";
import { ContenidoEntrega } from "./contenido-entrega";
import { enviarFormulario, enviarJson } from "./contexto-reto";

/** Lo que el servidor le muestra a la persona de su entrega más reciente (serializable). */
export type EntregaDelReto = {
  id: string;
  tipo: "imagen" | "link" | "texto";
  estado: "enviada" | "aprobada" | "ajuste_pedido";
  contenido: string;
  comentario: string | null;
};

/**
 * Entrega del reto (S3 + S4): texto, link https o captura (png/jpg/webp ≤ 5 MB). Enviarla abre el
 * reto siguiente (D1). Después Ger la aprueba o pide un ajuste con un comentario; con un ajuste la
 * persona reenvía (una entrega nueva) y lo ya abierto sigue abierto (I7, I20).
 */
export function EntregaPanel({
  retoSlug,
  entrega,
  vigente,
  siguiente,
}: {
  retoSlug: string;
  entrega: RetoMeta["entrega"];
  vigente: EntregaDelReto | null;
  /** Reto que se abre al enviar (el N+1 del recorrido), si existe. */
  siguiente: { slug: string; orden: number; titulo: string } | null;
}) {
  const router = useRouter();
  const [texto, setTexto] = useState("");
  const [archivo, setArchivo] = useState<File | null>(null);
  const [impacto, setImpacto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Un intento por clic en «Enviar»: si la petición se repite, el servidor lo reconoce (I5).
  const [intento, setIntento] = useState(() => crypto.randomUUID());
  const esImagen = entrega.tipo === "imagen";

  const hayQueEnviar = vigente === null || vigente.estado === "ajuste_pedido";
  const listo = esImagen ? archivo !== null : texto.trim() !== "";

  function elegirArchivo(f: File | null) {
    setError(null);
    if (f && f.size > MAX_BYTES_IMAGEN) {
      setArchivo(null);
      setError("La captura pesa más de 5 MB. Toma una más pequeña o reduce su tamaño e inténtalo de nuevo.");
      return;
    }
    setArchivo(f);
  }

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (enviando || !listo) return;
    setEnviando(true);
    setError(null);
    let r;
    if (esImagen && archivo) {
      const datos = new FormData();
      datos.set("archivo", archivo);
      datos.set("intento", intento);
      if (impacto.trim()) datos.set("impacto", impacto);
      r = await enviarFormulario(`/api/retos/${retoSlug}/entrega`, datos);
    } else {
      r = await enviarJson(`/api/retos/${retoSlug}/entrega`, "POST", { contenido: texto, intento, impacto: impacto.trim() || undefined });
    }
    setEnviando(false);
    if (r.ok) {
      setTexto("");
      setArchivo(null);
      setImpacto("");
      setIntento(crypto.randomUUID());
      router.refresh(); // el servidor es la fuente de verdad del estado
    } else {
      setError(r.mensaje);
      setIntento(crypto.randomUUID());
    }
  }

  const botonSiguiente = siguiente && (
    <Link
      href={`/reto/${siguiente.slug}`}
      className={cn(buttonVariants({ variant: hayQueEnviar ? "secondary" : "primary" }))}
    >
      Ir al reto {siguiente.orden}
      <Icon as={ArrowRight} />
    </Link>
  );

  return (
    <section aria-labelledby="entrega-titulo" className="rounded-card border border-neutral-200 bg-neutral-0 p-5">
      <h2 id="entrega-titulo" className="text-lg font-bold">
        Entrega
      </h2>
      <p className="mt-2 text-neutral-700">
        <RichText texto={entrega.instruccion} />
      </p>
      <div className="mt-4 space-y-3">
        {vigente && (
          <div className="space-y-3">
            {vigente.estado === "enviada" && (
              <p role="status" className="flex items-center gap-2 font-semibold text-neutral-900">
                <Icon as={Clock} />
                Entrega enviada
              </p>
            )}
            {vigente.estado === "aprobada" && (
              <p role="status" className="flex items-center gap-2 font-semibold text-neutral-900">
                <Icon as={Check} />
                Entrega aprobada
              </p>
            )}
            {vigente.estado === "ajuste_pedido" && (
              <p role="status" className="flex items-center gap-2 font-semibold text-neutral-900">
                <Icon as={MessageSquareWarning} />
                Ger pidió un ajuste
              </p>
            )}
            {vigente.comentario && (
              <div className="rounded-input bg-neutral-100 p-3">
                <p className="text-sm font-semibold text-neutral-900">Comentario de Ger</p>
                <p className="mt-1 whitespace-pre-wrap break-words text-neutral-900">{vigente.comentario}</p>
              </div>
            )}
            <div>
              <p className="mb-1 text-sm font-medium text-neutral-700">Lo que enviaste</p>
              <ContenidoEntrega entregaId={vigente.id} tipo={vigente.tipo} contenido={vigente.contenido} />
            </div>
            {vigente.estado === "enviada" && (
              <p className="text-sm text-neutral-700">Ger la revisará. No tienes que esperar para seguir.</p>
            )}
            {vigente.estado === "ajuste_pedido" && (
              <p className="text-sm text-neutral-700">
                Puedes seguir con el siguiente reto mientras ajustas esta entrega.
              </p>
            )}
          </div>
        )}

        {hayQueEnviar && (
          <form onSubmit={enviar} className="space-y-3">
            <div>
              <label htmlFor="entrega-campo" className="mb-1 block text-sm font-medium">
                {esImagen
                  ? "Tu captura (PNG, JPG o WebP, hasta 5 MB)"
                  : entrega.tipo === "link"
                    ? "Enlace (empieza con https://)"
                    : "Tu respuesta"}
              </label>
              {esImagen ? (
                <input
                  id="entrega-campo"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => elegirArchivo(e.target.files?.[0] ?? null)}
                  className="block w-full rounded-input border border-neutral-300 bg-neutral-0 p-2 text-neutral-900"
                />
              ) : (
                <textarea
                  id="entrega-campo"
                  rows={entrega.tipo === "link" ? 2 : 4}
                  value={texto}
                  onChange={(e) => setTexto(e.target.value)}
                  className="w-full rounded-input border border-neutral-300 bg-neutral-0 p-3 text-neutral-900"
                />
              )}
            </div>
            {entrega.pregunta && (
              <div>
                <label htmlFor="entrega-impacto" className="mb-1 block text-sm font-medium">
                  {entrega.pregunta.texto} <span className="font-normal text-neutral-700">(opcional)</span>
                </label>
                <input
                  id="entrega-impacto"
                  type="text"
                  inputMode={entrega.pregunta.tipo === "numero" ? "decimal" : "text"}
                  value={impacto}
                  onChange={(e) => setImpacto(e.target.value)}
                  maxLength={entrega.pregunta.tipo === "numero" ? 9 : 500}
                  className="min-h-11 w-full rounded-input border border-neutral-300 bg-neutral-0 px-3 text-neutral-900"
                />
              </div>
            )}
            <Button type="submit" variant="secondary" disabled={enviando || !listo}>
              {vigente ? "Enviar entrega ajustada" : "Enviar entrega"}
            </Button>
            {error && (
              <p role="alert" className="text-sm font-medium text-error">
                {error}
              </p>
            )}
          </form>
        )}

        {vigente && botonSiguiente}
      </div>
    </section>
  );
}
