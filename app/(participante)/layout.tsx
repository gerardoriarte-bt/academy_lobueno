import { AppShell } from "@/components/shell/app-shell";

const ITEMS = [
  { href: "/", etiqueta: "Inicio" },
  { href: "/catalogo", etiqueta: "Catálogo" },
  { href: "/nivelacion", etiqueta: "Nivelación" },
];

// TODO(S1-backend): exigir sesión y allowlist aquí, en el servidor. Hoy no hay auth.
export default function ParticipanteLayout({ children }: { children: React.ReactNode }) {
  return <AppShell items={ITEMS}>{children}</AppShell>;
}
