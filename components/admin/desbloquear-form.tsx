"use client";

import { useActionState } from "react";
import { desbloquearReto } from "@/app/admin/personas/actions";
import { Button } from "@/components/ui/button";

/** Desbloqueo manual de un reto para una persona (I7). Un select con label real y un botón. */
export function DesbloquearForm({
  userId,
  nombre,
  opciones,
  variante,
}: {
  /** La tabla y las tarjetas conviven en el DOM (una se oculta con CSS): ids distintos. */
  variante: "tabla" | "tarjeta";
  userId: string;
  nombre: string;
  opciones: { slug: string; orden: number; titulo: string }[];
}) {
  const [estado, accion, pendiente] = useActionState(desbloquearReto, null);
  if (opciones.length === 0 && !estado) return <span className="text-sm text-neutral-700">Nada bloqueado</span>;
  const idCampo = `desbloquear-${variante}-${userId}`;
  return (
    <form action={accion} className="space-y-2">
      <input type="hidden" name="userId" value={userId} />
      <div>
        <label htmlFor={idCampo} className="block text-sm font-semibold text-neutral-900">
          Desbloquear un reto para {nombre}
        </label>
        <select
          id={idCampo}
          name="retoSlug"
          required
          defaultValue=""
          className="mt-1 min-h-11 w-full rounded-input border border-neutral-300 bg-neutral-0 px-3 text-neutral-900"
        >
          <option value="" disabled>
            Elige un reto
          </option>
          {opciones.map((o) => (
            <option key={o.slug} value={o.slug}>
              {o.orden} · {o.titulo}
            </option>
          ))}
        </select>
      </div>
      <Button type="submit" variant="secondary" disabled={pendiente}>
        Desbloquear
      </Button>
      {estado && (
        <p role="status" className={estado.ok ? "text-sm text-neutral-900" : "text-sm font-medium text-error"}>
          {estado.ok ? "Hecho. " : "No se pudo. "}
          {estado.mensaje}
        </p>
      )}
    </form>
  );
}
