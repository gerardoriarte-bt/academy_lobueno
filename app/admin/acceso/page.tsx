import type { Metadata } from "next";
import { AccionesDeFila, FormularioInvitar } from "@/components/acceso/formularios";
import { listarAllowlist } from "@/lib/auth/allowlist-admin";
import { requireSuperadmin } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "Acceso · Admin" };

export default async function AccesoPage() {
  await requireSuperadmin();
  const filas = await listarAllowlist();
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-bold sm:text-4xl">Acceso</h1>
        <p className="mt-2 text-lg text-neutral-700">
          Quién puede entrar a Academy LoBueno. Los cambios se aplican en la siguiente pantalla que abra la persona.
        </p>
      </header>

      <FormularioInvitar />

      <section aria-labelledby="lista-acceso" className="space-y-3">
        <h2 id="lista-acceso" className="text-xl font-bold">
          Personas con acceso ({filas.length})
        </h2>
        <ul className="space-y-3">
          {filas.map((f) => (
            <li key={f.id} className="rounded-card border border-neutral-200 bg-neutral-0 p-4">
              <p className="font-semibold text-neutral-900 [overflow-wrap:anywhere]">{f.email}</p>
              <p className="mt-1 text-sm text-neutral-700">
                Rol: {f.rol === "superadmin" ? "Superadmin" : "Participante"} · Estado:{" "}
                {f.activo ? "Activo" : "Desactivado"}
              </p>
              <AccionesDeFila id={f.id} email={f.email} rol={f.rol} activo={f.activo} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
