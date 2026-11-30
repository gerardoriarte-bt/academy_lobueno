import type { ReactNode } from "react";

/** Pantallas sin menú (ingreso, "Pide acceso", sin permiso): una sola acción, centrada. */
export function PantallaSimple({
  titulo,
  descripcion,
  children,
}: {
  titulo: string;
  descripcion?: string;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-lg flex-col justify-center gap-6 px-4 py-10 sm:px-6">
      <p className="font-display text-lg font-bold text-neutral-900">Academia IA</p>
      <header>
        <h1 className="text-3xl font-bold sm:text-4xl">{titulo}</h1>
        {descripcion && <p className="mt-2 text-lg text-neutral-700">{descripcion}</p>}
      </header>
      {children}
    </main>
  );
}
