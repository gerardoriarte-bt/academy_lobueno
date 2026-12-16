import { Suspense } from "react";
import { AppShell } from "@/components/shell/app-shell";
import { BotonSalir } from "@/components/shell/boton-salir";
import { SoloSuperadmin } from "@/components/admin/solo-superadmin";

const ITEMS = [
  { href: "/admin/tablero", etiqueta: "Tablero" },
  { href: "/admin/personas", etiqueta: "Personas" },
  { href: "/admin/entregas", etiqueta: "Entregas" },
  { href: "/admin/retos", etiqueta: "Retos" },
  { href: "/admin/avisos", etiqueta: "Avisos" },
  { href: "/admin/plan", etiqueta: "Plan" },
  { href: "/admin/evaluacion", etiqueta: "Evaluación" },
  { href: "/admin/acceso", etiqueta: "Acceso" },
  { href: "/", etiqueta: "Ir a la academia" },
];

/** El guard de /admin vive en `SoloSuperadmin` (I2). Cada página y cada /api/admin/* lo repite. */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell items={ITEMS} etiqueta="Admin" acciones={<BotonSalir />}>
      <Suspense fallback={<p role="status" className="text-neutral-700">Cargando…</p>}>
        <SoloSuperadmin>{children}</SoloSuperadmin>
      </Suspense>
    </AppShell>
  );
}
