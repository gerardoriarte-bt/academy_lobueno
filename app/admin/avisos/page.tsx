import type { Metadata } from "next";
import Link from "next/link";
import { Bell } from "lucide-react";
import { AvisoForm } from "@/components/admin/aviso-form";
import { EmptyState } from "@/components/ui/empty-state";
import { requireSuperadmin } from "@/lib/auth/dal";
import { listarAvisosAdmin } from "@/lib/avisos";
import { getRetos } from "@/lib/content/retos";
import { AREAS, AREA_LABEL } from "@/lib/content/taxonomia";
import { fechaHoraTexto } from "@/lib/tiempo";
import { archivarAvisoAccion } from "./actions";

export const metadata: Metadata = { title: "Avisos · Admin" };

const ETIQUETA_TIPO = { manual: "Escrito por ti", reto_nuevo: "Automático · reto nuevo", reto_actualizado: "Automático · reto actualizado" } as const;

export default async function AvisosAdminPage() {
  await requireSuperadmin();
  const filas = await listarAvisosAdmin();
  const retos = getRetos()
    .map((r) => ({ slug: r.slug, titulo: r.titulo }))
    .sort((a, b) => a.titulo.localeCompare(b.titulo, "es"));
  const areas = AREAS.map((id) => ({ id, etiqueta: AREA_LABEL[id] }));
  const activos = filas.filter((f) => !f.archivado);

  return (
    <div className="space-y-8">
      <header>
        <h1 className="text-3xl font-bold sm:text-4xl">Avisos</h1>
        <p className="mt-2 text-lg text-neutral-700">
          Lo que las personas ven en la campana de la barra superior. Los avisos de «Reto nuevo» y «Reto actualizado» se crean solos.
        </p>
      </header>

      <AvisoForm retos={retos} areas={areas} />

      <section aria-labelledby="lista-avisos" className="space-y-3">
        <h2 id="lista-avisos" className="text-xl font-bold">
          Avisos ({activos.length} activos)
        </h2>
        {filas.length === 0 ? (
          <EmptyState icono={Bell} titulo="Todavía no hay avisos" descripcion="Escribe el primero en el formulario de arriba." />
        ) : (
          <ul className="space-y-3">
            {filas.map((f) => (
              <li key={f.id} className="rounded-card border border-neutral-200 bg-neutral-0 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-semibold text-neutral-900 [overflow-wrap:anywhere]">{f.titulo}</h3>
                    <p className="mt-1 text-neutral-700 [overflow-wrap:anywhere]">{f.texto}</p>
                    <p className="mt-2 text-sm text-neutral-700">
                      {ETIQUETA_TIPO[f.tipo]} · Para: {f.destino} · {fechaHoraTexto(f.creadoEn)} · Leído por {f.lecturas}{" "}
                      {f.lecturas === 1 ? "persona" : "personas"}
                      {f.archivado && " · Archivado"}
                    </p>
                    {f.enlace && (
                      <p className="mt-1 text-sm">
                        <Link href={f.enlace} className="text-accent-700 underline underline-offset-2 hover:text-accent-800">
                          Ver el reto
                        </Link>
                      </p>
                    )}
                  </div>
                  {!f.archivado && (
                    <form action={archivarAvisoAccion}>
                      <input type="hidden" name="avisoId" value={f.id} />
                      <button
                        type="submit"
                        className="inline-flex min-h-11 items-center rounded-input border border-neutral-900 px-4 text-sm font-semibold text-neutral-900 hover:bg-neutral-900 hover:text-neutral-0"
                      >
                        Archivar
                        <span className="sr-only">: {f.titulo}</span>
                      </button>
                    </form>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
