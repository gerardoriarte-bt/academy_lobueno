"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import {
  cambiarActivo,
  cambiarRol,
  invitar,
  type EstadoAccion,
} from "@/app/admin/acceso/actions";

function Mensaje({ estado }: { estado: EstadoAccion }) {
  if (!estado) return null;
  return (
    <p role="status" className={estado.ok ? "text-sm text-neutral-900" : "text-sm font-medium text-error"}>
      {estado.ok ? "Hecho. " : "No se pudo. "}
      {estado.mensaje}
    </p>
  );
}

export function FormularioInvitar() {
  const [estado, accion, pendiente] = useActionState(invitar, null);
  return (
    <form action={accion} className="space-y-4 rounded-card border border-neutral-200 bg-neutral-0 p-4 sm:p-6">
      <h2 className="text-xl font-bold">Invitar a una persona</h2>
      <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
        <div>
          <label htmlFor="invitar-email" className="block font-semibold text-neutral-900">
            Email de la persona
          </label>
          <input
            id="invitar-email"
            name="email"
            type="email"
            required
            autoComplete="off"
            className="mt-1 min-h-11 w-full rounded-input border border-neutral-300 bg-neutral-0 px-3 text-neutral-900"
          />
        </div>
        <div>
          <label htmlFor="invitar-rol" className="block font-semibold text-neutral-900">
            Rol
          </label>
          <select
            id="invitar-rol"
            name="rol"
            defaultValue="participante"
            className="mt-1 min-h-11 w-full rounded-input border border-neutral-300 bg-neutral-0 px-3 text-neutral-900"
          >
            <option value="participante">Participante</option>
            <option value="superadmin">Superadmin</option>
          </select>
        </div>
      </div>
      <Button type="submit" variant="primary" disabled={pendiente}>
        Invitar
      </Button>
      <Mensaje estado={estado} />
    </form>
  );
}

export function AccionesDeFila({
  id,
  email,
  rol,
  activo,
}: {
  id: string;
  email: string;
  rol: "participante" | "superadmin";
  activo: boolean;
}) {
  const [estadoRol, accionRol, pendienteRol] = useActionState(cambiarRol, null);
  const [estadoActivo, accionActivo, pendienteActivo] = useActionState(cambiarActivo, null);
  const rolNuevo = rol === "superadmin" ? "participante" : "superadmin";
  return (
    <div className="mt-3 space-y-2">
      <div className="flex flex-wrap gap-2">
        <form action={accionRol}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="rol" value={rolNuevo} />
          <Button type="submit" variant="secondary" disabled={pendienteRol}>
            {rol === "superadmin" ? "Pasar a participante" : "Hacer superadmin"}
            <span className="sr-only"> a {email}</span>
          </Button>
        </form>
        <form action={accionActivo}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="activo" value={activo ? "0" : "1"} />
          <Button type="submit" variant="secondary" disabled={pendienteActivo}>
            {activo ? "Desactivar" : "Reactivar"}
            <span className="sr-only"> a {email}</span>
          </Button>
        </form>
      </div>
      <Mensaje estado={estadoRol} />
      <Mensaje estado={estadoActivo} />
    </div>
  );
}
