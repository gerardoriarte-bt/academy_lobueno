"use client";

import { useActionState, useState } from "react";
import { revisarEntregaAccion } from "@/app/admin/entregas/actions";
import { Button } from "@/components/ui/button";

/** Aprobar o pedir ajuste (I20). El comentario es obligatorio solo al pedir un ajuste. */
export function RevisionForm({ entregaId, persona }: { entregaId: string; persona: string }) {
  const [estado, accion, pendiente] = useActionState(revisarEntregaAccion, null);
  const [comentario, setComentario] = useState("");
  const idCampo = `comentario-${entregaId}`;
  return (
    <form action={accion} className="mt-4 space-y-3">
      <input type="hidden" name="entregaId" value={entregaId} />
      <div>
        <label htmlFor={idCampo} className="mb-1 block text-sm font-medium">
          Comentario para {persona} (obligatorio si pides un ajuste)
        </label>
        <textarea
          id={idCampo}
          name="comentario"
          rows={3}
          maxLength={2000}
          value={comentario}
          onChange={(e) => setComentario(e.target.value)}
          className="w-full rounded-input border border-neutral-300 bg-neutral-0 p-3 text-neutral-900"
        />
      </div>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" name="resultado" value="aprobada" variant="secondary" disabled={pendiente}>
          Aprobar
          <span className="sr-only"> la entrega de {persona}</span>
        </Button>
        <Button
          type="submit"
          name="resultado"
          value="ajuste_pedido"
          variant="secondary"
          disabled={pendiente || comentario.trim() === ""}
        >
          Pedir ajuste
          <span className="sr-only"> a {persona}</span>
        </Button>
      </div>
      {estado && estado.entregaId === entregaId && (
        <p role="status" className={estado.ok ? "text-sm text-neutral-900" : "text-sm font-medium text-error"}>
          {estado.ok ? "Hecho. " : "No se pudo. "}
          {estado.mensaje}
        </p>
      )}
    </form>
  );
}
