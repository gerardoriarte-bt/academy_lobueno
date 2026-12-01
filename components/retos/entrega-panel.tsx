"use client";

import { ArrowRight, Check } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { buttonVariants } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { RichText } from "@/components/ui/rich-text";
import type { RetoMeta } from "@/lib/content/tipos";
import { cn } from "@/lib/utils";
import { enviarJson } from "./contexto-reto";

/**
 * Entrega del reto. S3: texto y link (https). La entrega enviada abre el reto siguiente (D1).
 * TODO(S4): subida real de imágenes a lib/storage con validación en el servidor (I19) y la
 * revisión de Ger (aprobar / pedir ajuste, reenvío).
 */
export function EntregaPanel({
  retoSlug,
  entrega,
  yaEnviada,
  siguiente,
}: {
  retoSlug: string;
  entrega: RetoMeta["entrega"];
  yaEnviada: boolean;
  /** Reto que se abre al enviar (el N+1 del recorrido), si existe. */
  siguiente: { slug: string; orden: number; titulo: string } | null;
}) {
  const [texto, setTexto] = useState("");
  const [enviada, setEnviada] = useState(yaEnviada);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Un intento por clic en «Enviar»: si la petición se repite, el servidor lo reconoce (I5).
  const [intento, setIntento] = useState(() => crypto.randomUUID());
  const soportada = entrega.tipo !== "imagen";

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (enviando || !texto.trim()) return;
    setEnviando(true);
    setError(null);
    const r = await enviarJson(`/api/retos/${retoSlug}/entrega`, "POST", { contenido: texto, intento });
    setEnviando(false);
    if (r.ok) setEnviada(true);
    else {
      setError(r.mensaje);
      setIntento(crypto.randomUUID());
    }
  }

  return (
    <section aria-labelledby="entrega-titulo" className="rounded-card border border-neutral-200 bg-neutral-0 p-5">
      <h2 id="entrega-titulo" className="text-lg font-bold">
        Entrega
      </h2>
      <p className="mt-2 text-neutral-700">
        <RichText texto={entrega.instruccion} />
      </p>
      <div className="mt-4 space-y-3">
        {enviada ? (
          <>
            <p role="status" className="flex items-center gap-2 font-semibold text-neutral-900">
              <Icon as={Check} />
              Entrega enviada
            </p>
            <p className="text-sm text-neutral-700">Ger la revisará. No tienes que esperar para seguir.</p>
            {siguiente && (
              <Link href={`/reto/${siguiente.slug}`} className={cn(buttonVariants({ variant: "primary" }))}>
                Ir al reto {siguiente.orden}
                <Icon as={ArrowRight} />
              </Link>
            )}
          </>
        ) : !soportada ? (
          <p className="rounded-input bg-neutral-100 p-3 text-neutral-900">
            Subir capturas todavía no está disponible. Cuando llegues a este paso, escríbele a Ger y te ayuda a
            entregarla.
          </p>
        ) : (
          <form onSubmit={enviar} className="space-y-3">
            <div>
              <label htmlFor="entrega-texto" className="mb-1 block text-sm font-medium">
                {entrega.tipo === "link" ? "Enlace (empieza con https://)" : "Tu respuesta"}
              </label>
              <textarea
                id="entrega-texto"
                rows={entrega.tipo === "link" ? 2 : 4}
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                className="w-full rounded-input border border-neutral-300 bg-neutral-0 p-3 text-neutral-900"
              />
            </div>
            <Button type="submit" variant="secondary" disabled={enviando || !texto.trim()}>
              Enviar entrega
            </Button>
            {error && (
              <p role="alert" className="text-sm font-medium text-error">
                {error}
              </p>
            )}
          </form>
        )}
      </div>
    </section>
  );
}
