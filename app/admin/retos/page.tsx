import type { Metadata } from "next";
import Link from "next/link";
import { CircleCheck, Eye, TriangleAlert } from "lucide-react";
import { Icon } from "@/components/ui/icon";
import { requireSuperadmin } from "@/lib/auth/dal";
import { listarRetosAdmin, type FilaRetoAdmin } from "@/lib/admin/retos";

export const metadata: Metadata = { title: "Retos · Admin" };

function Estado({ fila }: { fila: FilaRetoAdmin }) {
  if (fila.verificado === "pendiente") {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-neutral-900">
        <Icon as={TriangleAlert} size={16} />
        Pendiente
        {fila.porVerificar > 0 && <span className="font-normal text-neutral-700">· {fila.porVerificar} por verificar</span>}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-neutral-900">
      <Icon as={CircleCheck} size={16} />
      Verificado el {fila.verificado}
    </span>
  );
}

// Revisión interna del contenido (D7: el superadmin abre cualquier reto, también los pendientes).
export default async function RetosAdminPage() {
  await requireSuperadmin();
  const filas = listarRetosAdmin();
  const pendientes = filas.filter((f) => f.verificado === "pendiente").length;
  const grupos = [...new Set(filas.map((f) => f.grupo))];

  return (
    <div className="space-y-10">
      <header>
        <h1 className="text-3xl font-bold sm:text-4xl">Retos</h1>
        <p className="mt-2 max-w-[70ch] text-lg text-neutral-700">
          Todos los retos, tal como los verá cada persona. Ábrelos para revisarlos aunque estén pendientes o
          bloqueados. {pendientes} de {filas.length} siguen pendientes de verificar.
        </p>
        <p className="mt-2 max-w-[70ch] text-sm text-neutral-700">
          Para publicar uno: hazlo completo con tu cuenta de trabajo revisando su lista «Qué verificar» y pásale a
          Claude lo que encontraste. Él corrige el reto, quita las marcas y lo marca como verificado.
        </p>
      </header>

      {grupos.map((g) => (
        <section key={g} aria-labelledby={`g-${g}`}>
          <h2 id={`g-${g}`} className="mb-3 text-2xl font-bold">
            {g}
          </h2>
          <ul className="divide-y divide-neutral-200 overflow-hidden rounded-card border border-neutral-200 bg-neutral-0">
            {filas
              .filter((f) => f.grupo === g)
              .map((f) => (
                <li key={f.slug} className="flex flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-neutral-900">
                      <span className="tabular text-neutral-600">{f.orden}.</span> {f.titulo}
                    </p>
                    <p className="text-sm text-neutral-700">
                      Nivel {f.nivel} · {f.duracionMin} min · {f.pasos} pasos
                      {f.caminos.length > 0 && ` · caminos: ${f.caminos.join(", ")}`} ·{" "}
                      <span className="font-mono text-xs">{f.archivo}</span>
                    </p>
                  </div>
                  <Estado fila={f} />
                  <Link
                    href={`/reto/${f.slug}`}
                    className="inline-flex min-h-11 items-center gap-1.5 font-medium text-neutral-900 underline underline-offset-2 hover:text-accent-800"
                  >
                    <Icon as={Eye} size={16} />
                    Revisar<span className="sr-only"> {f.titulo}</span>
                  </Link>
                  {f.itemsVerificar.length > 0 && (
                    <details className="w-full border-t border-neutral-200 pt-2">
                      <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-neutral-900">
                        Qué verificar ({f.itemsVerificar.length})
                      </summary>
                      <ul className="mt-1 space-y-2 pb-1">
                        {f.itemsVerificar.map((it, i) => (
                          <li key={i} className="flex gap-3 text-sm">
                            <span aria-hidden="true" className="mt-0.5 inline-block size-4 shrink-0 border-2 border-neutral-900" />
                            <span>
                              <span className="font-semibold text-neutral-900">{it.donde}:</span>{" "}
                              <span className="text-neutral-700">{it.texto}</span>
                            </span>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
