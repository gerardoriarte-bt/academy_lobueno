"use client";

import { useActionState, useState } from "react";
import { ChevronDown, Copy } from "lucide-react";
import { guardarRevision, marcarVerificado, quitarVerificado, type EstadoAccion } from "@/app/admin/retos/actions";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { textoParaClaude } from "@/lib/verificacion/copiar";
import type { FilaRetoAdmin, ItemRevisable } from "@/lib/admin/retos";

function Mensaje({ estado }: { estado: EstadoAccion }) {
  if (!estado) return null;
  return (
    <p role="status" className={estado.ok ? "text-sm text-neutral-900" : "text-sm font-medium text-error"}>
      {estado.ok ? "" : "No se pudo. "}
      {estado.mensaje}
    </p>
  );
}

const campo = "mt-1 w-full rounded-input border border-neutral-300 bg-neutral-0 px-3 py-2 text-neutral-900";

/** Un punto de «Qué verificar»: «Funciona» / «Hay un problema» y una nota opcional; se guarda por punto (I31). */
function Punto({ slug, item, n }: { slug: string; item: ItemRevisable; n: number }) {
  const [estado, accion, pendiente] = useActionState(guardarRevision, null);
  const id = `${slug}-${n}`;
  return (
    <li className="rounded-card border border-neutral-200 bg-neutral-0 p-3">
      <form action={accion} className="space-y-2">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="clave" value={item.clave} />
        <fieldset>
          <legend className="text-sm">
            <span className="font-semibold text-neutral-900">{item.donde}:</span> <span className="text-neutral-700">{item.texto}</span>
          </legend>
          <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1">
            {(
              [
                ["funciona", "Funciona"],
                ["problema", "Hay un problema"],
              ] as const
            ).map(([valor, etiqueta]) => (
              <label key={valor} className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-neutral-900">
                <input type="radio" name="estado" value={valor} defaultChecked={item.revision?.estado === valor} required className="size-5 accent-neutral-900" />
                {etiqueta}
              </label>
            ))}
          </div>
        </fieldset>
        <div>
          <label htmlFor={`nota-${id}`} className="block text-sm font-semibold text-neutral-900">
            Nota (opcional)
          </label>
          <textarea id={`nota-${id}`} name="nota" rows={2} maxLength={2000} defaultValue={item.revision?.nota ?? ""} className={campo} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" variant="secondary" disabled={pendiente}>
            Guardar este punto
          </Button>
          {item.revision ? (
            <span className="text-sm text-neutral-700">Revisado: {item.revision.estado === "funciona" ? "funciona" : "hay un problema"}</span>
          ) : (
            <span className="text-sm text-neutral-700">Sin revisar</span>
          )}
        </div>
        <Mensaje estado={estado} />
      </form>
    </li>
  );
}

/** «Marcar como verificado» con confirmación en la página: muestra cuántos puntos tienen problema antes de publicar (D18). */
function Verificar({ fila, conProblema, sinRevisar }: { fila: FilaRetoAdmin; conProblema: number; sinRevisar: number }) {
  const [estado, accion, pendiente] = useActionState(marcarVerificado, null);
  const [confirmando, setConfirmando] = useState(false);
  return (
    <form action={accion} className="space-y-3 border-t border-neutral-200 pt-3">
      <input type="hidden" name="slug" value={fila.slug} />
      <div>
        <label htmlFor={`general-${fila.slug}`} className="block text-sm font-semibold text-neutral-900">
          Nota general (opcional)
        </label>
        <textarea id={`general-${fila.slug}`} name="nota" rows={2} maxLength={2000} className={campo} />
      </div>
      {!confirmando ? (
        <Button type="button" variant="primary" onClick={() => setConfirmando(true)}>
          Marcar como verificado
        </Button>
      ) : (
        <div role="group" aria-labelledby={`confirmar-${fila.slug}`} className="space-y-2 rounded-card border-2 border-neutral-900 bg-neutral-0 p-3">
          <p id={`confirmar-${fila.slug}`} className="text-sm font-semibold text-neutral-900">
            Vas a publicar «{fila.titulo}»: desde ahora lo puede abrir cualquier persona que lo tenga desbloqueado.
          </p>
          <p className="text-sm text-neutral-700">
            {conProblema > 0 ? `${conProblema} ${conProblema === 1 ? "punto tiene" : "puntos tienen"} un problema marcado. ` : "Ningún punto tiene problema marcado. "}
            {sinRevisar > 0 ? `${sinRevisar} ${sinRevisar === 1 ? "punto está" : "puntos están"} sin revisar.` : ""}
          </p>
          <div className="flex flex-wrap gap-3">
            <Button type="submit" variant="primary" disabled={pendiente}>
              Sí, publicar ahora
            </Button>
            <Button type="button" variant="secondary" onClick={() => setConfirmando(false)}>
              Cancelar
            </Button>
          </div>
        </div>
      )}
      <Mensaje estado={estado} />
    </form>
  );
}

function Quitar({ slug }: { slug: string }) {
  const [estado, accion, pendiente] = useActionState(quitarVerificado, null);
  return (
    <form action={accion} className="space-y-2 border-t border-neutral-200 pt-3">
      <input type="hidden" name="slug" value={slug} />
      <Button type="submit" variant="secondary" disabled={pendiente}>
        Quitar verificación
      </Button>
      <p className="text-sm text-neutral-700">El reto vuelve a «Próximamente» para todas las personas.</p>
      <Mensaje estado={estado} />
    </form>
  );
}

function CopiarParaClaude({ fila }: { fila: FilaRetoAdmin }) {
  const [copiado, setCopiado] = useState<"si" | "no" | null>(null);
  async function copiar() {
    const texto = textoParaClaude({
      archivo: fila.archivo,
      version: fila.version,
      items: fila.itemsVerificar,
      notaGeneral: fila.notaGeneral,
      verificadoEnPlataforma: fila.verificacionPlataforma ? fila.verificacionPlataforma.fecha.slice(0, 10) : null,
    });
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado("si");
    } catch {
      setCopiado("no");
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button type="button" variant="secondary" onClick={copiar}>
        <Icon as={Copy} size={16} />
        Copiar para Claude
      </Button>
      <span role="status" className="text-sm text-neutral-900">
        {copiado === "si" && "Copiado. Pégalo en tu conversación con Claude."}
        {copiado === "no" && "No pudimos copiar. Selecciona el texto a mano o revisa los permisos del navegador."}
      </span>
    </div>
  );
}

/** Revisión por punto, «Marcar como verificado», «Quitar verificación» y «Copiar para Claude» de un reto (D18). */
export function RevisionReto({ fila }: { fila: FilaRetoAdmin }) {
  const items = fila.itemsVerificar;
  const revisados = items.filter((i) => i.revision).length;
  const conProblema = items.filter((i) => i.revision?.estado === "problema").length;
  const pendienteEnRepo = fila.verificado === "pendiente";
  const verificadoAqui = pendienteEnRepo && fila.verificacionPlataforma !== null;
  return (
    <details className="group w-full border-t border-neutral-200 pt-2">
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-card border border-neutral-300 bg-neutral-0 px-4 text-sm font-semibold text-neutral-900 hover:border-accent-600 hover:text-accent-800 focus-visible:outline-2 focus-visible:outline-offset-2 [&::-webkit-details-marker]:hidden">
        {verificadoAqui ? "Ver verificación" : items.length > 0 ? `Verificar este reto · ${items.length} ${items.length === 1 ? "punto" : "puntos"}` : "Verificar este reto"}
        <Icon as={ChevronDown} size={16} className="transition-transform duration-150 ease-out group-open:rotate-180" />
      </summary>
      <div className="mt-2 space-y-4 pb-2">
        {items.length > 0 && (
          <>
            <p className="text-sm text-neutral-700" role="status">
              {revisados} de {items.length} revisados · {conProblema} con problema
            </p>
            <ul className="space-y-3">
              {items.map((it, i) => (
                <Punto key={it.clave} slug={fila.slug} item={it} n={i} />
              ))}
            </ul>
          </>
        )}
        {pendienteEnRepo && !verificadoAqui && <Verificar fila={fila} conProblema={conProblema} sinRevisar={items.length - revisados} />}
        {verificadoAqui && <Quitar slug={fila.slug} />}
        <CopiarParaClaude fila={fila} />
      </div>
    </details>
  );
}
