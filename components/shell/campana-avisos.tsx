"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { Bell } from "lucide-react";
import { marcarLeidosAccion } from "@/app/actions-avisos";
import { Icon } from "@/components/ui/icon";

export type AvisoCampana = { id: string; titulo: string; texto: string; enlace: string | null; fecha: string; leido: boolean };

const fecha = (iso: string) =>
  new Intl.DateTimeFormat("es-CO", { timeZone: "America/Bogota", day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));

/**
 * Botón con el número de avisos sin leer + panel con la lista. El contador y la lista vienen del servidor
 * (I32); aquí solo se abre y se cierra. Al abrir se marcan como leídos (acción del servidor) y el contador
 * baja a 0, pero la lista conserva la marca «Nuevo» de lo que estaba sin leer mientras sigue abierta.
 * Teclado: Enter/espacio abre, Escape cierra y devuelve el foco al botón, Tab recorre los enlaces y
 * al salir del panel se cierra.
 */
export function CampanaAvisos({ sinLeer, avisos }: { sinLeer: number; avisos: AvisoCampana[] }) {
  const [abierto, setAbierto] = useState(false);
  const [pendientes, setPendientes] = useState(sinLeer);
  const [nuevos, setNuevos] = useState<Set<string>>(new Set());
  const [, iniciar] = useTransition();
  const raiz = useRef<HTMLDivElement>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const idPanel = useId();

  useEffect(() => {
    if (!abierto) return;
    panel.current?.focus();
    const fuera = (e: MouseEvent) => {
      if (!raiz.current?.contains(e.target as Node)) setAbierto(false);
    };
    document.addEventListener("mousedown", fuera);
    return () => document.removeEventListener("mousedown", fuera);
  }, [abierto]);

  function alternar() {
    if (abierto) {
      setAbierto(false);
      return;
    }
    setNuevos(new Set(avisos.filter((a) => !a.leido).map((a) => a.id)));
    setAbierto(true);
    if (pendientes > 0) {
      setPendientes(0);
      iniciar(async () => {
        await marcarLeidosAccion();
      });
    }
  }

  const nombre = pendientes > 0 ? `Notificaciones, ${pendientes} sin leer` : "Notificaciones";

  return (
    <div
      ref={raiz}
      className="sm:relative"
      onKeyDown={(e) => {
        if (e.key === "Escape" && abierto) {
          e.stopPropagation();
          setAbierto(false);
          boton.current?.focus();
        }
      }}
      onBlur={(e) => {
        if (abierto && !raiz.current?.contains(e.relatedTarget as Node | null) && e.relatedTarget !== null) setAbierto(false);
      }}
    >
      <button
        ref={boton}
        type="button"
        aria-label={nombre}
        aria-expanded={abierto}
        aria-controls={idPanel}
        onClick={alternar}
        className="relative inline-flex min-h-11 min-w-11 items-center justify-center rounded-input px-3 text-neutral-300 transition-colors duration-150 ease-out hover:bg-neutral-900 hover:text-neutral-0"
      >
        <Icon as={Bell} />
        {pendientes > 0 && (
          <span
            aria-hidden="true"
            className="absolute right-1 top-1 inline-flex min-w-5 items-center justify-center rounded-full bg-accent-700 px-1 text-xs font-bold leading-5 text-neutral-0"
          >
            {pendientes > 99 ? "99+" : pendientes}
          </span>
        )}
      </button>
      {abierto && (
        <div
          id={idPanel}
          ref={panel}
          role="region"
          aria-label="Lista de notificaciones"
          tabIndex={-1}
          className="fixed inset-x-3 bottom-3 z-40 max-h-[70vh] overflow-y-auto rounded-card border border-neutral-200 bg-neutral-0 p-4 text-neutral-900 shadow-lg sm:absolute sm:inset-x-auto sm:bottom-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96"
        >
          <h2 className="text-lg font-bold">Notificaciones</h2>
          {avisos.length === 0 ? (
            <p className="mt-2 text-neutral-700">Todo al día. Cuando haya algo nuevo, lo verás aquí.</p>
          ) : (
            <ul className="mt-2 divide-y divide-neutral-200">
              {avisos.map((a) => (
                <li key={a.id} className="py-3">
                  <h3 className="font-semibold [overflow-wrap:anywhere]">
                    {nuevos.has(a.id) && <span className="mr-2 rounded-input bg-accent-50 px-1.5 py-0.5 text-xs font-bold text-accent-800">Nuevo</span>}
                    {a.titulo}
                  </h3>
                  <p className="mt-1 text-sm text-neutral-700 [overflow-wrap:anywhere]">{a.texto}</p>
                  <p className="mt-1 text-sm text-neutral-700">{fecha(a.fecha)}</p>
                  {a.enlace && (
                    <Link
                      href={a.enlace}
                      onClick={() => setAbierto(false)}
                      className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-accent-700 underline underline-offset-2 hover:text-accent-800"
                    >
                      Ver el reto
                      <span className="sr-only">: {a.titulo}</span>
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
