import { Suspense } from "react";
import { AppShell } from "@/components/shell/app-shell";
import { BotonSalir } from "@/components/shell/boton-salir";
import { requireUsuario } from "@/lib/auth/dal";

const ITEMS = [
  { href: "/", etiqueta: "Inicio" },
  { href: "/catalogo", etiqueta: "Catálogo" },
  { href: "/mapa", etiqueta: "Mapa" },
  { href: "/nivelacion", etiqueta: "Nivelación" },
];

/** Todo el participante exige sesión válida, verificada en el servidor contra la base (I22). */
export default function ParticipanteLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell items={ITEMS} acciones={<BotonSalir />}>
      <Suspense fallback={<p role="status" className="text-neutral-700">Cargando…</p>}>
        <ConSesion>{children}</ConSesion>
      </Suspense>
    </AppShell>
  );
}

async function ConSesion({ children }: { children: React.ReactNode }) {
  await requireUsuario();
  return <>{children}</>;
}
