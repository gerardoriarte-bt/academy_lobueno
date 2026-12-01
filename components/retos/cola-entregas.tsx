import { Check, Inbox, MessageSquareWarning } from "lucide-react";
import { RevisionForm } from "@/components/admin/revision-form";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import type { FilaRevision } from "@/lib/entregas/revision";
import { fechaHoraTexto, haceTexto } from "@/lib/tiempo";
import { ContenidoEntrega } from "./contenido-entrega";

/**
 * Cola de revisión de Ger (S4, I20): datos reales. Lo pendiente primero (lo más antiguo arriba) y
 * debajo las últimas revisadas. Todo texto de las personas se muestra escapado (I19).
 */
export function ColaEntregas({
  pendientes,
  revisadas,
  ahora,
}: {
  pendientes: FilaRevision[];
  revisadas: FilaRevision[];
  ahora: Date;
}) {
  return (
    <div className="space-y-10">
      <section aria-labelledby="pendientes-titulo" className="space-y-4">
        <h2 id="pendientes-titulo" className="text-2xl font-bold">
          Por revisar
        </h2>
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
          {pendientes.map((e) => (
            <li key={e.id} className="rounded-card border border-neutral-200 bg-neutral-0 p-5">
              <h3 className="text-lg font-bold">{e.persona}</h3>
              <p className="text-sm text-neutral-700">
                {e.retoTitulo} · {haceTexto(e.creadaEn, ahora)}, {fechaHoraTexto(e.creadaEn)}
                {e.reenvio && " · Reenvío tras un ajuste"}
              </p>
              {e.reenvio?.comentarioAnterior && (
                <p className="mt-3 rounded-input bg-neutral-100 p-3 text-sm text-neutral-900">
                  <span className="font-semibold">Lo que pediste antes: </span>
                  <span className="whitespace-pre-wrap break-words">{e.reenvio.comentarioAnterior}</span>
                </p>
              )}
              <div className="mt-3">
                <ContenidoEntrega entregaId={e.id} tipo={e.tipo} contenido={e.contenido} />
              </div>
              <RevisionForm entregaId={e.id} persona={e.persona} />
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="revisadas-titulo" className="space-y-4">
        <h2 id="revisadas-titulo" className="text-2xl font-bold">
          Revisadas hace poco
        </h2>
        {revisadas.length === 0 ? (
          <p className="rounded-card border border-neutral-200 bg-neutral-0 p-6 text-neutral-900">
            Todavía no has revisado ninguna entrega.
          </p>
        ) : (
          <ul className="space-y-3">
            {revisadas.map((e) => (
              <li key={e.id} className="rounded-card border border-neutral-200 bg-neutral-0 p-4">
                <h3 className="font-bold">{e.persona}</h3>
                <p className="text-sm text-neutral-700">
                  {e.retoTitulo} · {e.revisadaEn ? haceTexto(e.revisadaEn, ahora) : ""}
                </p>
                <p className="mt-2 inline-flex items-center gap-2 font-semibold text-neutral-900">
                  {e.estado === "aprobada" ? (
                    <>
                      <Icon as={Check} />
                      Aprobada
                    </>
                  ) : (
                    <>
                      <Icon as={MessageSquareWarning} />
                      Ajuste pedido
                    </>
                  )}
                </p>
                {e.comentario && (
                  <p className="mt-1 whitespace-pre-wrap break-words text-neutral-900">«{e.comentario}»</p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
