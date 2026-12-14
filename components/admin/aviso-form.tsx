"use client";

import { useActionState, useEffect, useRef } from "react";
import { crearAvisoAccion } from "@/app/admin/avisos/actions";
import { Button } from "@/components/ui/button";

const campo = "mt-1 min-h-11 w-full rounded-input border border-neutral-300 bg-neutral-0 px-3 text-neutral-900";

export function AvisoForm({
  retos,
  areas,
}: {
  retos: { slug: string; titulo: string }[];
  areas: { id: string; etiqueta: string }[];
}) {
  const [estado, accion, pendiente] = useActionState(crearAvisoAccion, null);
  const ref = useRef<HTMLFormElement>(null);
  // Al crear bien, el formulario vuelve vacío.
  useEffect(() => {
    if (estado?.ok) ref.current?.reset();
  }, [estado]);
  return (
    <form
      ref={ref}
      action={accion}
      className="space-y-4 rounded-card border border-neutral-200 bg-neutral-0 p-4 sm:p-6"
    >
      <h2 className="text-xl font-bold">Nuevo aviso</h2>
      <div>
        <label htmlFor="aviso-titulo" className="block font-semibold text-neutral-900">
          Título
        </label>
        <input id="aviso-titulo" name="titulo" type="text" required maxLength={120} autoComplete="off" className={campo} />
      </div>
      <div>
        <label htmlFor="aviso-texto" className="block font-semibold text-neutral-900">
          Texto
        </label>
        <textarea
          id="aviso-texto"
          name="texto"
          required
          rows={4}
          maxLength={1000}
          className="mt-1 w-full rounded-input border border-neutral-300 bg-neutral-0 p-3 text-neutral-900"
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="aviso-reto" className="block font-semibold text-neutral-900">
            Enlace a un reto (opcional)
          </label>
          <select id="aviso-reto" name="reto" defaultValue="" className={campo}>
            <option value="">Sin enlace</option>
            {retos.map((r) => (
              <option key={r.slug} value={r.slug}>
                {r.titulo}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="aviso-destino" className="block font-semibold text-neutral-900">
            Para quién es
          </label>
          <select id="aviso-destino" name="destino" defaultValue="todos" className={campo}>
            <option value="todos">Todos</option>
            {areas.map((a) => (
              <option key={a.id} value={a.id}>
                Solo el área de {a.etiqueta}
              </option>
            ))}
          </select>
        </div>
      </div>
      <Button type="submit" variant="primary" disabled={pendiente}>
        Publicar aviso
      </Button>
      {estado && (
        <p role="status" className={estado.ok ? "text-sm text-neutral-900" : "text-sm font-medium text-error"}>
          {estado.ok ? "" : "No se pudo. "}
          {estado.mensaje}
        </p>
      )}
    </form>
  );
}
