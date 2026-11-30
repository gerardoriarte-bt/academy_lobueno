import { AppShell } from "@/components/shell/app-shell";

const ITEMS = [
  { href: "/admin/personas", etiqueta: "Personas" },
  { href: "/admin/entregas", etiqueta: "Entregas" },
  { href: "/", etiqueta: "Ir a la academia" },
];

/**
 * NOTA (V0): este layout NO protege nada. El guard server-side de /admin
 * (sesión + rol superadmin, también en cada /api/admin/*) llega en S1-backend.
 */
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppShell items={ITEMS} etiqueta="Admin">
      {children}
    </AppShell>
  );
}
