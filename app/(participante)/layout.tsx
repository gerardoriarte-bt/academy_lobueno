import { Suspense } from "react";
import { AppShell } from "@/components/shell/app-shell";
import { BotonSalir } from "@/components/shell/boton-salir";
import Link from "next/link";
import { Campana } from "@/components/shell/campana";
import { getUsuario, requireUsuario } from "@/lib/auth/dal";

const ITEMS = [
  { href: "/", etiqueta: "Inicio" },
  { href: "/catalogo", etiqueta: "Catálogo" },
];

/** Todo el participante exige sesión válida, verificada en el servidor contra la base (I22). */
export default function ParticipanteLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell
      items={ITEMS}
      acciones={
        <>
          <Suspense fallback={null}>
            <Campana />
          </Suspense>
          <Suspense fallback={null}>
            <EnlaceAdmin />
          </Suspense>
          <BotonSalir />
        </>
      }
    >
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

/** Solo el superadmin ve el atajo a /admin desde la academia (el guard de /admin sigue en el servidor). */
async function EnlaceAdmin() {
  const usuario = await getUsuario();
  if (usuario?.rol !== "superadmin") return null;
  return (
    <Link
      href="/admin/personas"
      className="inline-flex min-h-11 items-center rounded-input px-3 text-sm font-medium text-neutral-0 hover:bg-neutral-900"
    >
      Admin
    </Link>
  );
}
