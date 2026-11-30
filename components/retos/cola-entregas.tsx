"use client";

import { Check } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Inbox } from "lucide-react";
import { ENTREGAS_EJEMPLO } from "@/lib/fixtures/admin";

type Decision = { tipo: "aprobada" } | { tipo: "ajuste"; comentario: string };

/**
 * Cola de revisión (V0): decisiones en estado local, no se guardan.
 * TODO(S4): aprobar / pedir ajuste con comentario, guardado y evento `entrega_revisada`.
 */
export function ColaEntregas() {
  const [decisiones, setDecisiones] = useState<Record<string, Decision>>({});
  const [ajustando, setAjustando] = useState<string | null>(null);
  const [comentario, setComentario] = useState("");
  const pendientes = ENTREGAS_EJEMPLO.filter((e) => !decisiones[e.id]);

  return (
    <div className="space-y-4">
      <p role="status" className="tabular text-sm text-neutral-700">
        {pendientes.length} por revisar
      </p>
      {pendientes.length === 0 && (
        <EmptyState
          icono={Inbox}
          titulo="No hay entregas por revisar"
          descripcion="Cuando alguien envíe una entrega, aparecerá aquí para que la apruebes o pidas un ajuste."
        />
      )}
      <ul className="space-y-4">
        {ENTREGAS_EJEMPLO.map((e) => {
          const d = decisiones[e.id];
          return (
            <li key={e.id} className="rounded-card border border-neutral-200 bg-neutral-0 p-5">
              <h2 className="text-lg font-bold">{e.persona}</h2>
              <p className="text-sm text-neutral-700">
                {e.reto} · {e.enviada}
              </p>
              <p className="mt-3 text-neutral-900">{e.resumen}</p>
              {d ? (
                <p role="status" className="mt-4 inline-flex items-center gap-2 font-semibold text-neutral-900">
                  {d.tipo === "aprobada" ? (
                    <>
                      <Icon as={Check} />
                      Aprobada
                    </>
                  ) : (
                    <>Ajuste pedido: «{d.comentario}»</>
                  )}
                </p>
              ) : ajustando === e.id ? (
                <div className="mt-4 space-y-3">
                  <label htmlFor={`ajuste-${e.id}`} className="block text-sm font-medium">
                    Qué debe ajustar la persona
                  </label>
                  <textarea
                    id={`ajuste-${e.id}`}
                    rows={3}
                    value={comentario}
                    onChange={(ev) => setComentario(ev.target.value)}
                    className="w-full rounded-input border border-neutral-300 bg-neutral-0 p-3 text-neutral-900"
                  />
                  <div className="flex flex-wrap gap-3">
                    <Button
                      variant="secondary"
                      disabled={comentario.trim() === ""}
                      onClick={() => {
                        setDecisiones((x) => ({ ...x, [e.id]: { tipo: "ajuste", comentario: comentario.trim() } }));
                        setAjustando(null);
                        setComentario("");
                      }}
                    >
                      Enviar ajuste
                    </Button>
                    <Button variant="ghost" onClick={() => setAjustando(null)}>
                      Cancelar
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="mt-4 flex flex-wrap gap-3">
                  <Button
                    variant="secondary"
                    onClick={() => setDecisiones((x) => ({ ...x, [e.id]: { tipo: "aprobada" } }))}
                  >
                    Aprobar
                    <span className="sr-only"> entrega de {e.persona}</span>
                  </Button>
                  <Button variant="ghost" onClick={() => setAjustando(e.id)}>
                    Pedir ajuste
                    <span className="sr-only"> a {e.persona}</span>
                  </Button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
