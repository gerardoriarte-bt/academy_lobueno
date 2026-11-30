"use client";

import { Upload } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { RichText } from "@/components/ui/rich-text";
import type { RetoMeta } from "@/lib/content/tipos";

/**
 * UI de entrega (V0): no sube nada. TODO(S4): subida real a lib/storage con
 * validación de tipo y tamaño en el servidor, y evento `entrega_enviada`.
 */
export function EntregaPanel({ entrega }: { entrega: RetoMeta["entrega"] }) {
  const [archivo, setArchivo] = useState<string | null>(null);
  const [texto, setTexto] = useState("");
  const [enviada, setEnviada] = useState(false);
  const listo = entrega.tipo === "imagen" ? archivo !== null : texto.trim().length > 0;

  return (
    <section aria-labelledby="entrega-titulo" className="rounded-card border border-neutral-200 bg-neutral-0 p-5">
      <h2 id="entrega-titulo" className="text-lg font-bold">
        Entrega
      </h2>
      <p className="mt-2 text-neutral-700">
        <RichText texto={entrega.instruccion} />
      </p>
      <div className="mt-4 space-y-3">
        {entrega.tipo === "imagen" ? (
          <div>
            <label className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-input border border-neutral-300 bg-neutral-0 px-5 text-base font-semibold text-neutral-900 transition-colors duration-150 ease-out hover:bg-neutral-100 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent-600">
              <Icon as={Upload} />
              Subir captura
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => {
                  setArchivo(e.target.files?.[0]?.name ?? null);
                  setEnviada(false);
                }}
              />
            </label>
            {archivo && <p className="mt-2 text-sm text-neutral-700">Archivo elegido: {archivo}</p>}
          </div>
        ) : (
          <div>
            <label htmlFor="entrega-texto" className="mb-1 block text-sm font-medium">
              {entrega.tipo === "link" ? "Enlace" : "Tu respuesta"}
            </label>
            <textarea
              id="entrega-texto"
              rows={4}
              value={texto}
              onChange={(e) => {
                setTexto(e.target.value);
                setEnviada(false);
              }}
              className="w-full rounded-input border border-neutral-300 bg-neutral-0 p-3 text-neutral-900"
            />
          </div>
        )}
        <Button variant="secondary" disabled={!listo} onClick={() => setEnviada(true)}>
          Enviar entrega
        </Button>
        {enviada && (
          <p role="status" className="text-sm text-neutral-700">
            Vista previa: por ahora esta entrega no se guarda.
          </p>
        )}
      </div>
    </section>
  );
}
